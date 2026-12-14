package com.aak.activationmanager.crypto

import java.io.ByteArrayOutputStream
import java.security.KeyFactory
import java.security.PrivateKey
import java.security.PublicKey
import java.security.Signature
import java.security.spec.PKCS8EncodedKeySpec
import java.security.spec.X509EncodedKeySpec
import java.util.Arrays
import java.util.Base64
import java.util.Locale

/**
 * Exact byte-for-byte compatible implementation of AAK Stream's offline ECDSA P-256
 * activation protocol (`tools/activation-cli/index.mjs` & `DeviceActivationModule.kt`).
 */
object ActivationCodec {

    const val FORMAT_VERSION: Byte = 0x01
    const val DEFAULT_TIER_FLAGS: Byte = 0x01
    const val REQUEST_PACKET_BYTES = 20
    const val ACTIVATION_PACKET_BYTES = 70
    const val REQUEST_BASE32_LENGTH = 32
    const val ACTIVATION_BASE32_LENGTH = 112
    const val DEVICE_HASH_BYTES = 16
    const val SIGNATURE_BYTES = 64

    // UTC 2026-01-01T00:00:00Z in milliseconds
    const val EPOCH_2026_UTC_MS = 1_767_225_600_000L
    const val MS_PER_DAY = 86_400_000L

    // Embedded public key matching DeviceActivationModule.kt
    const val AAK_STREAM_PUBLIC_KEY_SPKI_BASE64 =
        "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAESX22up76pjKFRn4xBDeUc4bboHQrNN8cGXTYaZjzmlbV039K6kQeFN9TV3W44AxNPXUE/Ie0rVDSzp8WErFQkg=="

    private const val CROCKFORD_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"
    private val CROCKFORD_DECODE_MAP: IntArray = IntArray(128) { -1 }.apply {
        CROCKFORD_ALPHABET.forEachIndexed { index, ch ->
            this[ch.code] = index
            this[ch.lowercaseChar().code] = index
        }
        // Ambiguity aliases from Crockford spec
        this['O'.code] = 0; this['o'.code] = 0
        this['I'.code] = 1; this['i'.code] = 1
        this['L'.code] = 1; this['l'.code] = 1
    }

    private val MESSAGE_MAGIC = byteArrayOf('A'.code.toByte(), 'A'.code.toByte(), 'K'.code.toByte(), FORMAT_VERSION)

    data class ParsedRequest(
        val canonicalRequestCode: String,
        val deviceHashHex: String,
        val deviceHash16: ByteArray,
        val flags: Int,
        val fingerprintShort: String
    ) {
        override fun equals(other: Any?): Boolean {
            if (this === other) return true
            if (other !is ParsedRequest) return false
            return canonicalRequestCode == other.canonicalRequestCode &&
                deviceHash16.contentEquals(other.deviceHash16) &&
                flags == other.flags
        }

        override fun hashCode(): Int {
            var result = canonicalRequestCode.hashCode()
            result = 31 * result + deviceHash16.contentHashCode()
            result = 31 * result + flags
            return result
        }
    }

    data class GeneratedActivation(
        val requestCode: String,
        val activationCode: String,
        val deviceHashHex: String,
        val fingerprintShort: String,
        val tierFlags: Int,
        val issuedDays: Int,
        val issuedDateIso: String
    )

    data class VerifiedActivation(
        val formatVersion: Int,
        val tierFlags: Int,
        val issuedDays: Int
    )

    /**
     * Extracts an `AAKR-...` request code even if surrounded by chat/WhatsApp text,
     * extra whitespace, or line breaks.
     */
    fun extractRequestCandidate(rawInput: String): String {
        val trimmed = rawInput.trim()
        if (trimmed.isEmpty()) return ""

        // First look for explicit AAKR prefix + exact 32 payload chars anywhere in pasted chat text
        val match = Regex("""(?i)AAKR(?:[-:\s]*[0-9A-Za-z]){$REQUEST_BASE32_LENGTH}""").find(trimmed)
        if (match != null) {
            return match.value.trim()
        }
        return trimmed
    }

    fun parseRequestCode(rawInput: String): ParsedRequest {
        val candidate = extractRequestCandidate(rawInput)
        if (candidate.isEmpty()) {
            throw IllegalArgumentException("Paste or share a user's AAKR request code first.")
        }

        val withoutPrefix = candidate.replace(Regex("""(?i)^AAKR[-:\s]*"""), "")
        val decoded = decodeCrockford(withoutPrefix, expectedLength = REQUEST_PACKET_BYTES)

        val version = decoded[0]
        if (version != FORMAT_VERSION) {
            throw IllegalArgumentException("Unsupported request code version: ${version.toInt() and 0xFF}")
        }

        val expectedCrc = ((decoded[18].toInt() and 0xFF) shl 8) or (decoded[19].toInt() and 0xFF)
        val actualCrc = crc16Ccitt(decoded, 18)
        if (expectedCrc != actualCrc) {
            throw IllegalArgumentException("Invalid request code checksum. Ask the user to copy it again.")
        }

        val deviceHash16 = decoded.copyOfRange(1, 17)
        val flags = decoded[17].toInt() and 0xFF
        val canonicalCode = "AAKR-" + group4(encodeCrockford(decoded))
        val hashHex = deviceHash16.joinToString("") { "%02x".format(Locale.US, it) }

        return ParsedRequest(
            canonicalRequestCode = canonicalCode,
            deviceHashHex = hashHex,
            deviceHash16 = deviceHash16,
            flags = flags,
            fingerprintShort = "${hashHex.take(6).uppercase(Locale.US)}…${hashHex.takeLast(4).uppercase(Locale.US)}"
        )
    }

    fun signRequestCode(
        requestInput: String,
        privateKey: PrivateKey,
        tierFlags: Int = DEFAULT_TIER_FLAGS.toInt(),
        nowEpochMs: Long = System.currentTimeMillis(),
        expectedPublicKeySpkiBase64: String = AAK_STREAM_PUBLIC_KEY_SPKI_BASE64
    ): GeneratedActivation {
        require(tierFlags in 0..0xFF) { "Tier flags out of range: $tierFlags" }
        val parsed = parseRequestCode(requestInput)
        val issuedDays = computeIssuedDays(nowEpochMs)
        val message = buildCanonicalMessage(parsed.deviceHash16, tierFlags, issuedDays)

        val signer = Signature.getInstance("SHA256withECDSA")
        signer.initSign(privateKey)
        signer.update(message)
        val derSig = signer.sign()
        val sig64 = derToP1363(derSig)

        val packet = ByteArray(ACTIVATION_PACKET_BYTES)
        packet[0] = FORMAT_VERSION
        packet[1] = tierFlags.toByte()
        packet[2] = ((issuedDays ushr 8) and 0xFF).toByte()
        packet[3] = (issuedDays and 0xFF).toByte()
        System.arraycopy(sig64, 0, packet, 4, SIGNATURE_BYTES)

        val crc = crc16Ccitt(packet, ACTIVATION_PACKET_BYTES - 2)
        packet[68] = ((crc ushr 8) and 0xFF).toByte()
        packet[69] = (crc and 0xFF).toByte()

        val activationCode = "AAKA-" + group4(encodeCrockford(packet))

        // Mandatory self-verification against AAK Stream's public key before returning
        verifyActivationCode(
            activationCode = activationCode,
            deviceHash16 = parsed.deviceHash16,
            publicKeySpkiBase64 = expectedPublicKeySpkiBase64
        )

        val issuedInstant = java.time.Instant.ofEpochMilli(
            EPOCH_2026_UTC_MS + issuedDays.toLong() * MS_PER_DAY
        )
        val issuedDateIso = issuedInstant.toString().substring(0, 10)

        return GeneratedActivation(
            requestCode = parsed.canonicalRequestCode,
            activationCode = activationCode,
            deviceHashHex = parsed.deviceHashHex,
            fingerprintShort = parsed.fingerprintShort,
            tierFlags = tierFlags,
            issuedDays = issuedDays,
            issuedDateIso = issuedDateIso
        )
    }

    /**
     * Verifies a signed `AAKA-...` activation code against the public key and device hash,
     * mirroring `DeviceActivationModule.kt`.
     */
    fun verifyActivationCode(
        activationCode: String,
        deviceHash16: ByteArray,
        publicKeySpkiBase64: String = AAK_STREAM_PUBLIC_KEY_SPKI_BASE64
    ): VerifiedActivation {
        require(deviceHash16.size == DEVICE_HASH_BYTES) { "deviceHash16 must be 16 bytes" }
        val normalized = activationCode.trim().replace(Regex("""(?i)^AAKA[-:\s]*"""), "")
        val packet = decodeCrockford(normalized, expectedLength = ACTIVATION_PACKET_BYTES)

        if (packet[0] != FORMAT_VERSION) {
            throw IllegalArgumentException("Unsupported activation code version")
        }
        val expectedCrc = ((packet[68].toInt() and 0xFF) shl 8) or (packet[69].toInt() and 0xFF)
        val actualCrc = crc16Ccitt(packet, ACTIVATION_PACKET_BYTES - 2)
        if (expectedCrc != actualCrc) {
            throw IllegalArgumentException("Activation code checksum mismatch")
        }

        val tierFlags = packet[1].toInt() and 0xFF
        val issuedDays = ((packet[2].toInt() and 0xFF) shl 8) or (packet[3].toInt() and 0xFF)
        val sig64 = packet.copyOfRange(4, 68)
        val derSig = p1363ToDer(sig64)
        val message = buildCanonicalMessage(deviceHash16, tierFlags, issuedDays)

        val publicKey = loadPublicKey(publicKeySpkiBase64)
        val verifier = Signature.getInstance("SHA256withECDSA")
        verifier.initVerify(publicKey)
        verifier.update(message)
        if (!verifier.verify(derSig)) {
            throw IllegalStateException("Generated signature failed verification against AAK Stream public key.")
        }

        return VerifiedActivation(
            formatVersion = packet[0].toInt() and 0xFF,
            tierFlags = tierFlags,
            issuedDays = issuedDays
        )
    }

    fun parseAndValidatePkcs8PrivateKey(
        pemText: String,
        expectedPublicKeySpkiBase64: String = AAK_STREAM_PUBLIC_KEY_SPKI_BASE64
    ): ByteArray {
        val trimmed = pemText.trim()
        if (trimmed.contains("BEGIN EC PRIVATE KEY")) {
            throw IllegalArgumentException(
                "SEC1 'EC PRIVATE KEY' format is not supported. Import the PKCS#8 'BEGIN PRIVATE KEY' PEM file (aak-activation-private.pem)."
            )
        }
        if (!trimmed.contains("BEGIN PRIVATE KEY") || !trimmed.contains("END PRIVATE KEY")) {
            throw IllegalArgumentException(
                "Invalid private key format. Paste the full PEM text starting with -----BEGIN PRIVATE KEY-----."
            )
        }

        val base64Body = trimmed
            .replace("-----BEGIN PRIVATE KEY-----", "")
            .replace("-----END PRIVATE KEY-----", "")
            .replace(Regex("""\s+"""), "")

        val pkcs8Bytes = try {
            Base64.getDecoder().decode(base64Body)
        } catch (e: IllegalArgumentException) {
            throw IllegalArgumentException("Private key Base64 decoding failed.", e)
        }

        try {
            val privateKey = KeyFactory.getInstance("EC").generatePrivate(PKCS8EncodedKeySpec(pkcs8Bytes))
            verifyPrivateKeyMatchesPublicKey(privateKey, expectedPublicKeySpkiBase64)
            return pkcs8Bytes
        } catch (e: SecurityException) {
            Arrays.fill(pkcs8Bytes, 0.toByte())
            throw e
        } catch (e: Exception) {
            Arrays.fill(pkcs8Bytes, 0.toByte())
            throw IllegalArgumentException(e.message ?: "Invalid ECDSA P-256 PKCS#8 private key.", e)
        }
    }

    fun loadPrivateKeyFromPkcs8Bytes(pkcs8Bytes: ByteArray): PrivateKey {
        return KeyFactory.getInstance("EC").generatePrivate(PKCS8EncodedKeySpec(pkcs8Bytes))
    }

    fun loadPublicKey(spkiBase64: String = AAK_STREAM_PUBLIC_KEY_SPKI_BASE64): PublicKey {
        val spkiBytes = Base64.getDecoder().decode(spkiBase64)
        return KeyFactory.getInstance("EC").generatePublic(X509EncodedKeySpec(spkiBytes))
    }

    /**
     * Cryptographically verifies that [privateKey] corresponds to AAK Stream's embedded ECDSA P-256 public key.
     */
    fun verifyPrivateKeyMatchesPublicKey(
        privateKey: PrivateKey,
        expectedPublicKeySpkiBase64: String = AAK_STREAM_PUBLIC_KEY_SPKI_BASE64
    ) {
        val challenge = "AAK-OWNER-KEY-MATCH-V1".toByteArray(Charsets.UTF_8)
        val signer = Signature.getInstance("SHA256withECDSA")
        signer.initSign(privateKey)
        signer.update(challenge)
        val signature = signer.sign()

        val expectedPublicKey = loadPublicKey(expectedPublicKeySpkiBase64)
        val verifier = Signature.getInstance("SHA256withECDSA")
        verifier.initVerify(expectedPublicKey)
        verifier.update(challenge)
        if (!verifier.verify(signature)) {
            throw SecurityException(
                "Private key mismatch: this key does not match AAK Stream's embedded public key. Key was NOT saved."
            )
        }
    }

    fun buildCanonicalMessage(deviceHash16: ByteArray, tierFlags: Int, issuedDays: Int): ByteArray {
        require(deviceHash16.size == DEVICE_HASH_BYTES) { "deviceHash16 must be 16 bytes" }
        val message = ByteArray(24)
        System.arraycopy(MESSAGE_MAGIC, 0, message, 0, 4)
        System.arraycopy(deviceHash16, 0, message, 4, DEVICE_HASH_BYTES)
        message[20] = (tierFlags and 0xFF).toByte()
        message[21] = 0x00
        message[22] = ((issuedDays ushr 8) and 0xFF).toByte()
        message[23] = (issuedDays and 0xFF).toByte()
        return message
    }

    fun computeIssuedDays(nowEpochMs: Long): Int {
        val deltaDays = kotlin.math.floor((nowEpochMs - EPOCH_2026_UTC_MS).toDouble() / MS_PER_DAY.toDouble()).toLong()
        return deltaDays.coerceIn(0L, 0xFFFFL).toInt()
    }

    fun crc16Ccitt(bytes: ByteArray, length: Int = bytes.size): Int {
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
        return crc and 0xFFFF
    }

    fun encodeCrockford(bytes: ByteArray): String {
        var bits = 0
        var value = 0
        val out = StringBuilder((bytes.size * 8 + 4) / 5)
        for (b in bytes) {
            value = (value shl 8) or (b.toInt() and 0xFF)
            bits += 8
            while (bits >= 5) {
                out.append(CROCKFORD_ALPHABET[(value ushr (bits - 5)) and 0x1F])
                bits -= 5
            }
        }
        if (bits > 0) {
            out.append(CROCKFORD_ALPHABET[(value shl (5 - bits)) and 0x1F])
        }
        return out.toString()
    }

    fun decodeCrockford(raw: String, expectedLength: Int): ByteArray {
        val cleaned = raw.replace(Regex("""[-:\s]+"""), "").uppercase(Locale.US)
        if (cleaned.isEmpty()) {
            throw IllegalArgumentException("Activation code cannot be empty.")
        }

        val out = ByteArrayOutputStream()
        var bits = 0
        var value = 0
        for (ch in cleaned) {
            val code = ch.code
            val symbol = if (code < 128) CROCKFORD_DECODE_MAP[code] else -1
            if (symbol < 0) {
                throw IllegalArgumentException("Unexpected character '$ch' in code.")
            }
            value = (value shl 5) or symbol
            bits += 5
            if (bits >= 8) {
                out.write((value ushr (bits - 8)) and 0xFF)
                bits -= 8
            }
        }

        val bytes = out.toByteArray()
        if (bytes.size != expectedLength) {
            throw IllegalArgumentException(
                "Invalid code length: expected $expectedLength bytes, decoded ${bytes.size}."
            )
        }
        return bytes
    }

    fun group4(value: String): String {
        return value.chunked(4).joinToString("-")
    }

    /**
     * Converts ASN.1 DER ECDSA signature (`30 len 02 rLen r 02 sLen s`) into 64-byte IEEE-P1363 (`r || s`).
     */
    fun derToP1363(der: ByteArray): ByteArray {
        var offset = 0
        if (der.size < 8 || der[offset++] != 0x30.toByte()) {
            throw IllegalArgumentException("Invalid ECDSA DER sequence header.")
        }
        val seqLen = readDerLength(der, offset).also { offset = it.second }.first
        if (offset + seqLen != der.size) {
            throw IllegalArgumentException("Invalid ECDSA DER sequence length.")
        }

        val r = readDerUnsignedInt(der, offset).also { offset = it.second }.first
        val s = readDerUnsignedInt(der, offset).also { offset = it.second }.first
        if (offset != der.size) {
            throw IllegalArgumentException("Unexpected trailing bytes in ECDSA DER signature.")
        }

        val result = ByteArray(SIGNATURE_BYTES)
        copyRightAligned(r, result, 0, 32)
        copyRightAligned(s, result, 32, 32)
        return result
    }

    /**
     * Inverse helper used by verification tests: 64-byte IEEE-P1363 (`r || s`) -> ASN.1 DER.
     */
    fun p1363ToDer(p1363: ByteArray): ByteArray {
        require(p1363.size == SIGNATURE_BYTES) { "Expected 64-byte IEEE-P1363 signature." }
        val rEnc = encodeDerPositiveInt(p1363.copyOfRange(0, 32))
        val sEnc = encodeDerPositiveInt(p1363.copyOfRange(32, 64))
        val totalLen = rEnc.size + sEnc.size
        val out = ByteArrayOutputStream()
        out.write(0x30)
        if (totalLen >= 0x80) {
            out.write(0x81)
        }
        out.write(totalLen)
        out.write(rEnc)
        out.write(sEnc)
        return out.toByteArray()
    }

    private fun readDerLength(data: ByteArray, start: Int): Pair<Int, Int> {
        if (start >= data.size) throw IllegalArgumentException("Truncated DER length.")
        val first = data[start].toInt() and 0xFF
        return if ((first and 0x80) == 0) {
            first to (start + 1)
        } else {
            val numBytes = first and 0x7F
            if (numBytes != 1 || start + 1 >= data.size) {
                throw IllegalArgumentException("Unsupported DER length encoding.")
            }
            (data[start + 1].toInt() and 0xFF) to (start + 2)
        }
    }

    private fun readDerUnsignedInt(data: ByteArray, start: Int): Pair<ByteArray, Int> {
        if (start >= data.size || data[start] != 0x02.toByte()) {
            throw IllegalArgumentException("Expected ASN.1 INTEGER tag.")
        }
        val (len, contentStart) = readDerLength(data, start + 1)
        if (len <= 0 || contentStart + len > data.size) {
            throw IllegalArgumentException("Invalid ASN.1 INTEGER length.")
        }
        val raw = data.copyOfRange(contentStart, contentStart + len)
        var firstNonZero = 0
        while (firstNonZero < raw.size && raw[firstNonZero] == 0.toByte()) {
            firstNonZero++
        }
        val stripped = if (firstNonZero == raw.size) byteArrayOf(0) else raw.copyOfRange(firstNonZero, raw.size)
        return stripped to (contentStart + len)
    }

    private fun copyRightAligned(src: ByteArray, dst: ByteArray, dstOffset: Int, width: Int) {
        if (src.size > width) {
            throw IllegalArgumentException("ECDSA coordinate exceeds $width bytes.")
        }
        val padding = width - src.size
        System.arraycopy(src, 0, dst, dstOffset + padding, src.size)
    }

    private fun encodeDerPositiveInt(raw: ByteArray): ByteArray {
        var i = 0
        while (i < raw.size && raw[i] == 0.toByte()) i++
        val trimmed = if (i == raw.size) byteArrayOf(0) else raw.copyOfRange(i, raw.size)
        val needsLeadingZero = (trimmed[0].toInt() and 0x80) != 0
        val out = ByteArrayOutputStream()
        out.write(0x02)
        out.write(trimmed.size + if (needsLeadingZero) 1 else 0)
        if (needsLeadingZero) out.write(0x00)
        out.write(trimmed)
        return out.toByteArray()
    }
}
