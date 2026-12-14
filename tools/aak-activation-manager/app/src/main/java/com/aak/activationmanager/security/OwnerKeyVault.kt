package com.aak.activationmanager.security

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.security.keystore.KeyInfo
import com.aak.activationmanager.crypto.ActivationCodec
import java.io.File
import java.security.KeyStore
import java.security.PrivateKey
import java.util.Arrays
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.GCMParameterSpec

/**
 * Hardware/AndroidKeyStore-backed AES-256-GCM vault for the owner's ECDSA P-256 private key.
 *
 * Security invariants:
 * - Never embeds any private key in source code, assets, or resources.
 * - Validated against AAK Stream's public key before sealing into KeyStore AES-256-GCM.
 * - Requires [OwnerAuthSession] proof token from [AuthGuard] for any operation touching key material.
 * - Clears plaintext PKCS#8 byte arrays in `finally` blocks immediately after use.
 */
class OwnerKeyVault(private val appContext: Context) {

    data class VaultStatus(
        val isConfigured: Boolean,
        val hardwareBacked: Boolean,
        val importedAtMs: Long?
    )

    private val vaultFile = File(appContext.filesDir, VAULT_FILENAME)
    private val metaFile = File(appContext.filesDir, META_FILENAME)

    fun readStatus(): VaultStatus {
        val exists = vaultFile.exists() && vaultFile.length() > IV_LENGTH_BYTES + 16
        val importedAt = if (exists && metaFile.exists()) {
            metaFile.readText(Charsets.UTF_8).trim().toLongOrNull()
        } else {
            null
        }
        val hw = isKeyHardwareBacked()
        return VaultStatus(
            isConfigured = exists,
            hardwareBacked = hw,
            importedAtMs = importedAt
        )
    }

    /**
     * Parses, validates against AAK Stream's embedded public key, and encrypts the PKCS#8 key
     * using an AndroidKeyStore AES-256-GCM key.
     */
    fun importPrivateKeyPem(session: OwnerAuthSession, pemText: String): VaultStatus {
        session.verifyActive()
        val pkcs8Bytes = ActivationCodec.parseAndValidatePkcs8PrivateKey(pemText)
        try {
            val secretKey = getOrCreateAesKey()
            val cipher = Cipher.getInstance(TRANSFORMATION)
            cipher.init(Cipher.ENCRYPT_MODE, secretKey)
            val iv = cipher.iv
            require(iv.size == IV_LENGTH_BYTES) { "Unexpected GCM IV length: ${iv.size}" }
            val ciphertext = cipher.doFinal(pkcs8Bytes)

            val sealedPayload = ByteArray(1 + iv.size + ciphertext.size)
            sealedPayload[0] = VAULT_FORMAT_VERSION
            System.arraycopy(iv, 0, sealedPayload, 1, iv.size)
            System.arraycopy(ciphertext, 0, sealedPayload, 1 + iv.size, ciphertext.size)

            writeAtomically(vaultFile, sealedPayload)
            metaFile.writeText(System.currentTimeMillis().toString(), Charsets.UTF_8)
            return readStatus()
        } finally {
            Arrays.fill(pkcs8Bytes, 0.toByte())
        }
    }

    /**
     * Unseals the private key momentarily under an authenticated owner session, executes [block],
     * and wipes plaintext key material right after.
     */
    fun <T> withDecryptedPrivateKey(session: OwnerAuthSession, block: (PrivateKey) -> T): T {
        session.verifyActive()
        if (!vaultFile.exists()) {
            throw IllegalStateException("No owner private key imported yet. Import aak-activation-private.pem in Key Vault first.")
        }

        val sealed = vaultFile.readBytes()
        if (sealed.size <= 1 + IV_LENGTH_BYTES + 16 || sealed[0] != VAULT_FORMAT_VERSION) {
            throw IllegalStateException("Stored key vault is corrupted or uses an unsupported format.")
        }

        val iv = sealed.copyOfRange(1, 1 + IV_LENGTH_BYTES)
        val ciphertext = sealed.copyOfRange(1 + IV_LENGTH_BYTES, sealed.size)

        val secretKey = getExistingAesKey()
            ?: throw IllegalStateException("AndroidKeyStore vault key unavailable. Re-import your private key.")

        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.DECRYPT_MODE, secretKey, GCMParameterSpec(GCM_TAG_BITS, iv))

        val pkcs8Bytes = cipher.doFinal(ciphertext)
        return try {
            val privateKey = ActivationCodec.loadPrivateKeyFromPkcs8Bytes(pkcs8Bytes)
            // Verify key integrity again before using it to sign
            ActivationCodec.verifyPrivateKeyMatchesPublicKey(privateKey)
            block(privateKey)
        } finally {
            Arrays.fill(pkcs8Bytes, 0.toByte())
        }
    }

    fun deleteVaultKey(session: OwnerAuthSession): VaultStatus {
        session.verifyActive()
        if (vaultFile.exists()) {
            // Overwrite file before unlinking
            val zero = ByteArray(vaultFile.length().toInt().coerceAtLeast(32))
            vaultFile.writeBytes(zero)
            vaultFile.delete()
        }
        if (metaFile.exists()) {
            metaFile.delete()
        }
        val keyStore = KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }
        if (keyStore.containsAlias(KEY_ALIAS)) {
            keyStore.deleteEntry(KEY_ALIAS)
        }
        return readStatus()
    }

    private fun getExistingAesKey(): SecretKey? {
        val keyStore = KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }
        return keyStore.getKey(KEY_ALIAS, null) as? SecretKey
    }

    private fun getOrCreateAesKey(): SecretKey {
        getExistingAesKey()?.let { return it }

        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEYSTORE)
        val spec = KeyGenParameterSpec.Builder(
            KEY_ALIAS,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .setRandomizedEncryptionRequired(true)
            .build()
        generator.init(spec)
        return generator.generateKey()
    }

    private fun isKeyHardwareBacked(): Boolean {
        return try {
            val key = getExistingAesKey() ?: return false
            val factory = SecretKeyFactory.getInstance(key.algorithm, ANDROID_KEYSTORE)
            val info = factory.getKeySpec(key, KeyInfo::class.java) as KeyInfo
            if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.S) {
                info.securityLevel == KeyProperties.SECURITY_LEVEL_TRUSTED_ENVIRONMENT ||
                    info.securityLevel == KeyProperties.SECURITY_LEVEL_STRONGBOX
            } else {
                @Suppress("DEPRECATION")
                info.isInsideSecureHardware
            }
        } catch (_: Exception) {
            false
        }
    }

    private fun writeAtomically(target: File, data: ByteArray) {
        val tmp = File(target.parentFile, "${target.name}.tmp")
        tmp.writeBytes(data)
        if (target.exists()) {
            target.delete()
        }
        if (!tmp.renameTo(target)) {
            tmp.copyTo(target, overwrite = true)
            tmp.delete()
        }
    }

    companion object {
        private const val ANDROID_KEYSTORE = "AndroidKeyStore"
        private const val KEY_ALIAS = "com.aak.activation.manager.vault.aes256"
        private const val TRANSFORMATION = "AES/GCM/NoPadding"
        private const val IV_LENGTH_BYTES = 12
        private const val GCM_TAG_BITS = 128
        private const val VAULT_FORMAT_VERSION: Byte = 0x01
        private const val VAULT_FILENAME = "owner_key_vault.bin"
        private const val META_FILENAME = "owner_key_meta.txt"
    }
}
