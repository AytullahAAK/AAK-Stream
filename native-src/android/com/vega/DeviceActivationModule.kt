package com.vega

import android.annotation.SuppressLint
import android.os.Build
import android.provider.Settings
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.WritableMap
import com.facebook.react.uimanager.ViewManager
import java.io.File
import java.nio.ByteBuffer
import java.security.KeyFactory
import java.security.KeyStore
import java.security.MessageDigest
import java.security.PublicKey
import java.security.Signature
import java.security.spec.X509EncodedKeySpec
import java.time.Instant
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.util.Locale
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Offline device-bound cryptographic activation verifier & AndroidKeyStore seal.
 *
 * Security properties:
 * - Embeds ONLY the owner's ECDSA P-256 public key (SPKI DER); never any private key
 *   or static bypass password.
 * - Request code derives deterministically from ANDROID_ID + stable device traits so
 *   reinstalling on the same device keeps the exact same request & activation code,
 *   while other devices produce a different digest and fail ECDSA verification.
 * - Verified activation packets are encrypted via a non-exportable AndroidKeyStore
 *   AES-256-GCM key in private filesDir, isolated from MMKV and JSON backups.
 */
class DeviceActivationModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    companion object {
        const val NAME = "DeviceActivation"
        private const val TAG = "DeviceActivation"
        private const val SEAL_FILE_NAME = ".aak_device_seal.bin"
        private const val KEYSTORE_PROVIDER = "AndroidKeyStore"
        private const val KEYSTORE_ALIAS = "com.aak.stream.activation_seal_v1"
        private const val AES_GCM_TRANSFORMATION = "AES/GCM/NoPadding"
        private const val GCM_TAG_BITS = 128
        private const val SEAL_FORMAT_VERSION: Byte = 0x01
        private const val CODE_VERSION: Byte = 0x01
        private const val EPOCH_2026_UTC_SECONDS = 1767225600L // 2026-01-01T00:00:00Z
        private const val SECONDS_PER_DAY = 86400L

        private const val CROCKFORD_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"

        // Owner's ECDSA P-256 (prime256v1 / secp256r1) X.509 SPKI public key ONLY.
        private const val PUBLIC_KEY_SPKI_BASE64 =
            "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAESX22up76pjKFRn4xBDeUc4bboHQrNN8cGXTYaZjzmlbV039K6kQeFN9TV3W44AxNPXUE/Ie0rVDSzp8WErFQkg=="
    }

    override fun getName(): String = NAME

    @ReactMethod
    fun getActivationStatus(promise: Promise) {
        try {
            val identity = computeDeviceIdentity()
            val stored = readAndVerifySeal(identity.deviceHash16)
            promise.resolve(buildStatusMap(identity, stored))
        } catch (error: Exception) {
            VegaLog.w(TAG, "Failed reading activation status", error)
            promise.reject("ACTIVATION_READ_FAILED", error.message, error)
        }
    }

    @ReactMethod
    fun activateWithCode(rawCode: String, promise: Promise) {
        try {
            val packet = parseActivationPacket(rawCode)
            val identity = computeDeviceIdentity()

            val canonicalMsg = buildCanonicalMessage(
                deviceHash16 = identity.deviceHash16,
                tierFlags = packet.tierFlags,
                issuedDays = packet.issuedDays,
            )

            if (!verifyEcdsaP256(canonicalMsg, packet.signature64)) {
                promise.reject(
                    "SIGNATURE_INVALID",
                    "This activation code is not valid for this device.",
                )
                return
            }

            writeSealedPacket(packet.rawPacket, identity.deviceHash16)
            val verified = VerifiedRecord(
                tierFlags = packet.tierFlags,
                issuedDays = packet.issuedDays,
                issuedDateIso = formatIssuedDayIso(packet.issuedDays),
            )
            promise.resolve(buildStatusMap(identity, verified))
        } catch (error: ActivationParseException) {
            promise.reject(error.errorCode, error.message)
        } catch (error: Exception) {
            VegaLog.w(TAG, "Failed activating device", error)
            promise.reject("ACTIVATION_FAILED", error.message ?: "Activation failed", error)
        }
    }

    private data class DeviceIdentity(
        val deviceHash16: ByteArray,
        val requestCode: String,
        val shortDeviceId: String,
        val deviceLabel: String,
    )

    private data class ParsedActivationPacket(
        val rawPacket: ByteArray,
        val tierFlags: Int,
        val issuedDays: Int,
        val signature64: ByteArray,
    )

    private data class VerifiedRecord(
        val tierFlags: Int,
        val issuedDays: Int,
        val issuedDateIso: String,
    )

    private class ActivationParseException(
        val errorCode: String,
        message: String,
    ) : IllegalArgumentException(message)

    @SuppressLint("HardwareIds")
    private fun computeDeviceIdentity(): DeviceIdentity {
        val androidId = runCatching {
            Settings.Secure.getString(
                reactContext.contentResolver,
                Settings.Secure.ANDROID_ID,
            )?.trim().orEmpty()
        }.getOrDefault("").ifEmpty { "unavailable" }

        val pkg = reactContext.packageName.orEmpty()
        val brand = Build.BRAND.orEmpty()
        val manufacturer = Build.MANUFACTURER.orEmpty()
        val model = Build.MODEL.orEmpty()
        val board = Build.BOARD.orEmpty()
        val hardware = Build.HARDWARE.orEmpty()

        val seed = "AAK-DEV-V1|$androidId|$pkg|$brand|$manufacturer|$model|$board|$hardware"
        val fullDigest = MessageDigest.getInstance("SHA-256")
            .digest(seed.toByteArray(Charsets.UTF_8))
        val deviceHash16 = fullDigest.copyOfRange(0, 16)

        val requestBytes = ByteArray(20)
        requestBytes[0] = CODE_VERSION
        System.arraycopy(deviceHash16, 0, requestBytes, 1, 16)
        requestBytes[17] = 0x00
        val crc = crc16Ccitt(requestBytes, 18)
        requestBytes[18] = ((crc ushr 8) and 0xFF).toByte()
        requestBytes[19] = (crc and 0xFF).toByte()

        val requestCode = "AAKR-${group4(encodeCrockford(requestBytes))}"
        val shortId = deviceHash16.copyOfRange(0, 4).joinToString("") {
            String.format(Locale.US, "%02X", it.toInt() and 0xFF)
        }
        val label = listOf(manufacturer.trim(), model.trim())
            .filter { it.isNotEmpty() }
            .distinct()
            .joinToString(" ")
            .ifEmpty { "Android Device" }

        return DeviceIdentity(
            deviceHash16 = deviceHash16,
            requestCode = requestCode,
            shortDeviceId = shortId,
            deviceLabel = label,
        )
    }

    private fun parseActivationPacket(rawCode: String): ParsedActivationPacket {
        val trimmed = rawCode.trim().uppercase(Locale.US)
        val body = if (trimmed.startsWith("AAKA")) {
            trimmed.replace(Regex("^AAKA[-:\\s]*"), "")
        } else {
            trimmed
        }

        val packet = try {
            decodeCrockford(body, expectedByteLength = 70)
        } catch (err: IllegalArgumentException) {
            throw ActivationParseException("INVALID_FORMAT", err.message ?: "Invalid activation code format.")
        }

        if (packet[0] != CODE_VERSION) {
            throw ActivationParseException(
                "UNSUPPORTED_VERSION",
                "Unsupported activation code version (${packet[0].toInt() and 0xFF}).",
            )
        }

        val expectedCrc = ((packet[68].toInt() and 0xFF) shl 8) or (packet[69].toInt() and 0xFF)
        val actualCrc = crc16Ccitt(packet, 68)
        if (expectedCrc != actualCrc) {
            throw ActivationParseException(
                "CHECKSUM_MISMATCH",
                "Activation code checksum mismatch. Please double-check every character.",
            )
        }

        val tierFlags = packet[1].toInt() and 0xFF
        val issuedDays = ((packet[2].toInt() and 0xFF) shl 8) or (packet[3].toInt() and 0xFF)
        val signature64 = packet.copyOfRange(4, 68)

        return ParsedActivationPacket(
            rawPacket = packet,
            tierFlags = tierFlags,
            issuedDays = issuedDays,
            signature64 = signature64,
        )
    }

    private fun buildCanonicalMessage(
        deviceHash16: ByteArray,
        tierFlags: Int,
        issuedDays: Int,
    ): ByteArray {
        val msg = ByteArray(24)
        msg[0] = 'A'.code.toByte()
        msg[1] = 'A'.code.toByte()
        msg[2] = 'K'.code.toByte()
        msg[3] = CODE_VERSION
        System.arraycopy(deviceHash16, 0, msg, 4, 16)
        msg[20] = (tierFlags and 0xFF).toByte()
        msg[21] = 0x00
        msg[22] = ((issuedDays ushr 8) and 0xFF).toByte()
        msg[23] = (issuedDays and 0xFF).toByte()
        return msg
    }

    private fun loadPublicKey(): PublicKey {
        val spki = Base64.decode(PUBLIC_KEY_SPKI_BASE64, Base64.DEFAULT)
        return KeyFactory.getInstance("EC").generatePublic(X509EncodedKeySpec(spki))
    }

    private fun verifyEcdsaP256(message: ByteArray, sig64: ByteArray): Boolean {
        val derSig = p1363ToDer(sig64)
        val verifier = Signature.getInstance("SHA256withECDSA")
        verifier.initVerify(loadPublicKey())
        verifier.update(message)
        return verifier.verify(derSig)
    }

    private fun p1363ToDer(sig64: ByteArray): ByteArray {
        require(sig64.size == 64) { "Expected 64-byte ECDSA signature" }
        val r = encodeDerInteger(sig64.copyOfRange(0, 32))
        val s = encodeDerInteger(sig64.copyOfRange(32, 64))
        val totalLen = r.size + s.size
        val out = ByteArray(2 + totalLen)
        out[0] = 0x30.toByte()
        out[1] = totalLen.toByte()
        System.arraycopy(r, 0, out, 2, r.size)
        System.arraycopy(s, 0, out, 2 + r.size, s.size)
        return out
    }

    private fun encodeDerInteger(raw32: ByteArray): ByteArray {
        var firstNonZero = 0
        while (firstNonZero < raw32.size - 1 && raw32[firstNonZero].toInt() == 0) {
            firstNonZero++
        }
        val unsigned = raw32.copyOfRange(firstNonZero, raw32.size)
        val needsLeadingZero = (unsigned[0].toInt() and 0x80) != 0
        val valueLen = unsigned.size + if (needsLeadingZero) 1 else 0
        val out = ByteArray(2 + valueLen)
        out[0] = 0x02.toByte()
        out[1] = valueLen.toByte()
        var dst = 2
        if (needsLeadingZero) {
            out[dst++] = 0x00
        }
        System.arraycopy(unsigned, 0, out, dst, unsigned.size)
        return out
    }

    private fun getOrCreateSealKey(): SecretKey {
        val keyStore = KeyStore.getInstance(KEYSTORE_PROVIDER).apply { load(null) }
        val existing = keyStore.getKey(KEYSTORE_ALIAS, null) as? SecretKey
        if (existing != null) return existing

        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE_PROVIDER)
        val spec = KeyGenParameterSpec.Builder(
            KEYSTORE_ALIAS,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .setRandomizedEncryptionRequired(true)
            .build()
        generator.init(spec)
        return generator.generateKey()
    }

    private fun sealFile(): File = File(reactContext.filesDir, SEAL_FILE_NAME)

    private fun writeSealedPacket(packet70: ByteArray, deviceHash16: ByteArray) {
        val secretKey = getOrCreateSealKey()
        val cipher = Cipher.getInstance(AES_GCM_TRANSFORMATION)
        cipher.init(Cipher.ENCRYPT_MODE, secretKey)
        cipher.updateAAD(deviceHash16)
        val iv = cipher.iv
        val ciphertext = cipher.doFinal(packet70)

        val outBuffer = ByteBuffer.allocate(2 + iv.size + ciphertext.size)
        outBuffer.put(SEAL_FORMAT_VERSION)
        outBuffer.put(iv.size.toByte())
        outBuffer.put(iv)
        outBuffer.put(ciphertext)

        val target = sealFile()
        val temp = File(reactContext.filesDir, "$SEAL_FILE_NAME.tmp")
        temp.writeBytes(outBuffer.array())
        if (target.exists()) target.delete()
        if (!temp.renameTo(target)) {
            target.writeBytes(outBuffer.array())
            temp.delete()
        }
    }

    private fun readAndVerifySeal(deviceHash16: ByteArray): VerifiedRecord? {
        val file = sealFile()
        if (!file.exists()) return null

        return try {
            val raw = file.readBytes()
            if (raw.size < 16 || raw[0] != SEAL_FORMAT_VERSION) return null
            val ivLen = raw[1].toInt() and 0xFF
            if (ivLen < 12 || raw.size <= 2 + ivLen) return null

            val iv = raw.copyOfRange(2, 2 + ivLen)
            val ciphertext = raw.copyOfRange(2 + ivLen, raw.size)

            val keyStore = KeyStore.getInstance(KEYSTORE_PROVIDER).apply { load(null) }
            val secretKey = keyStore.getKey(KEYSTORE_ALIAS, null) as? SecretKey ?: return null

            val cipher = Cipher.getInstance(AES_GCM_TRANSFORMATION)
            cipher.init(Cipher.DECRYPT_MODE, secretKey, GCMParameterSpec(GCM_TAG_BITS, iv))
            cipher.updateAAD(deviceHash16)
            val plaintext = cipher.doFinal(ciphertext)

            if (plaintext.size != 70 || plaintext[0] != CODE_VERSION) return null
            val expectedCrc = ((plaintext[68].toInt() and 0xFF) shl 8) or (plaintext[69].toInt() and 0xFF)
            if (expectedCrc != crc16Ccitt(plaintext, 68)) return null

            val tierFlags = plaintext[1].toInt() and 0xFF
            val issuedDays = ((plaintext[2].toInt() and 0xFF) shl 8) or (plaintext[3].toInt() and 0xFF)
            val sig64 = plaintext.copyOfRange(4, 68)
            val msg = buildCanonicalMessage(deviceHash16, tierFlags, issuedDays)
            if (!verifyEcdsaP256(msg, sig64)) return null

            VerifiedRecord(
                tierFlags = tierFlags,
                issuedDays = issuedDays,
                issuedDateIso = formatIssuedDayIso(issuedDays),
            )
        } catch (error: Exception) {
            VegaLog.w(TAG, "Sealed device activation failed verification", error)
            null
        }
    }

    private fun buildStatusMap(
        identity: DeviceIdentity,
        verified: VerifiedRecord?,
    ): WritableMap = Arguments.createMap().apply {
        putBoolean("activated", verified != null)
        putString("requestCode", identity.requestCode)
        putString("shortDeviceId", identity.shortDeviceId)
        putString("deviceLabel", identity.deviceLabel)
        if (verified != null) {
            putInt("tierFlags", verified.tierFlags)
            putInt("issuedDays", verified.issuedDays)
            putString("issuedDateIso", verified.issuedDateIso)
        } else {
            putNull("issuedDateIso")
            putInt("tierFlags", 0)
        }
    }

    private fun formatIssuedDayIso(issuedDays: Int): String {
        val epochSec = EPOCH_2026_UTC_SECONDS + issuedDays.toLong() * SECONDS_PER_DAY
        return DateTimeFormatter.ISO_LOCAL_DATE
            .withZone(ZoneOffset.UTC)
            .format(Instant.ofEpochSecond(epochSec))
    }

    private fun crc16Ccitt(bytes: ByteArray, length: Int): Int {
        var crc = 0xFFFF
        for (i in 0 until length) {
            crc = crc xor ((bytes[i].toInt() and 0xFF) shl 8)
            for (bit in 0 until 8) {
                crc = if ((crc and 0x8000) != 0) {
                    ((crc shl 1) xor 0x1021) and 0xFFFF
                } else {
                    (crc shl 1) and 0xFFFF
                }
            }
        }
        return crc
    }

    private fun encodeCrockford(bytes: ByteArray): String {
        val sb = StringBuilder((bytes.size * 8 + 4) / 5)
        var buffer = 0
        var bitsLeft = 0
        for (b in bytes) {
            buffer = (buffer shl 8) or (b.toInt() and 0xFF)
            bitsLeft += 8
            while (bitsLeft >= 5) {
                val idx = (buffer ushr (bitsLeft - 5)) and 0x1F
                bitsLeft -= 5
                sb.append(CROCKFORD_ALPHABET[idx])
            }
        }
        if (bitsLeft > 0) {
            val idx = (buffer shl (5 - bitsLeft)) and 0x1F
            sb.append(CROCKFORD_ALPHABET[idx])
        }
        return sb.toString()
    }

    private fun decodeCrockford(input: String, expectedByteLength: Int): ByteArray {
        val clean = input
            .uppercase(Locale.US)
            .replace(Regex("[\\s-]+"), "")
            .replace('O', '0')
            .replace('I', '1')
            .replace('L', '1')

        if (clean.isEmpty()) {
            throw IllegalArgumentException("Activation code is empty.")
        }

        val out = ArrayList<Byte>(expectedByteLength)
        var buffer = 0
        var bitsLeft = 0

        for (ch in clean) {
            val idx = CROCKFORD_ALPHABET.indexOf(ch)
            if (idx == -1) {
                throw IllegalArgumentException("Invalid character \"$ch\" in activation code.")
            }
            buffer = (buffer shl 5) or idx
            bitsLeft += 5
            if (bitsLeft >= 8) {
                out.add(((buffer ushr (bitsLeft - 8)) and 0xFF).toByte())
                bitsLeft -= 8
            }
        }

        if (out.size != expectedByteLength) {
            throw IllegalArgumentException(
                "Invalid activation code length (expected $expectedByteLength bytes, got ${out.size}).",
            )
        }
        return out.toByteArray()
    }

    private fun group4(str: String): String = str.chunked(4).joinToString("-")
}

class DeviceActivationPackage : ReactPackage {
    override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
        listOf(DeviceActivationModule(reactContext))

    override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
        emptyList()
}
