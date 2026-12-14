package com.vega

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
import com.facebook.react.bridge.WritableArray
import com.facebook.react.bridge.WritableMap
import com.facebook.react.uimanager.ViewManager
import java.io.File
import java.nio.ByteBuffer
import java.security.KeyStore
import java.security.MessageDigest
import java.security.SecureRandom
import java.time.Instant
import java.util.Locale
import java.util.concurrent.Executors
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.PBEKeySpec
import org.json.JSONArray
import org.json.JSONObject

/**
 * Hardware-sealed local credential & identity vault for AAK Stream's Hybrid Account System.
 *
 * Security properties:
 * - Stored in private filesDir encrypted via a non-exportable AndroidKeyStore AES-256-GCM key,
 *   completely isolated from MMKV, JSON settings backups, and DeviceActivationModule's ECDSA seal.
 * - Passwords are NEVER stored in plaintext; derived via PBKDF2WithHmacSHA256 (120,000 iterations,
 *   16-byte SecureRandom salt) and verified using constant-time MessageDigest.isEqual.
 * - Never exposes password salts, hashes, or raw cloud tokens into generic profile lists.
 */
class AccountVaultModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    companion object {
        const val NAME = "AccountVault"
        private const val TAG = "AccountVault"
        private const val VAULT_FILE_NAME = ".aak_account_vault.bin"
        private const val KEYSTORE_PROVIDER = "AndroidKeyStore"
        private const val KEYSTORE_ALIAS = "com.aak.stream.account_vault_v1"
        private const val AES_GCM_TRANSFORMATION = "AES/GCM/NoPadding"
        private const val GCM_TAG_BITS = 128
        private const val VAULT_FORMAT_VERSION: Byte = 0x01
        private val VAULT_AAD = "AAK-ACCOUNT-VAULT-V1".toByteArray(Charsets.UTF_8)

        private const val PBKDF2_ALGORITHM = "PBKDF2WithHmacSHA256"
        private const val PBKDF2_ITERATIONS = 120_000
        private const val PBKDF2_KEY_BITS = 256
        private const val SALT_BYTES = 16

        private const val MAX_FAILED_ATTEMPTS = 5
        private const val LOCKOUT_DURATION_MS = 30_000L

        // Excludes ambiguous I, L, O, U for clean manual entry & copying.
        private const val ID_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"

        private val secureRandom = SecureRandom()
        private val ioExecutor = Executors.newSingleThreadExecutor { runnable ->
            Thread(runnable, "aak-account-vault").apply { isDaemon = true }
        }
    }

    override fun getName(): String = NAME

    @ReactMethod
    fun getVaultState(promise: Promise) {
        ioExecutor.execute {
            try {
                val state = readVaultJson()
                promise.resolve(buildPublicStateMap(state))
            } catch (error: Exception) {
                VegaLog.w(TAG, "Failed reading account vault", error)
                promise.reject("VAULT_READ_FAILED", error.message ?: "Unable to read account vault.")
            }
        }
    }

    @ReactMethod
    fun createOfflineAccount(
        displayName: String,
        username: String,
        email: String?,
        password: String,
        avatarPresetId: String?,
        promise: Promise,
    ) {
        ioExecutor.execute {
            try {
                val cleanName = displayName.trim()
                if (cleanName.length < 2) {
                    promise.reject("INVALID_INPUT", "Display name must be at least 2 characters.")
                    return@execute
                }
                if (password.length < 6) {
                    promise.reject("INVALID_INPUT", "Password must be at least 6 characters.")
                    return@execute
                }

                val cleanUsername = sanitizeUsername(username.ifBlank { cleanName })
                val cleanEmail = email?.trim()?.lowercase(Locale.US)?.takeIf { it.isNotEmpty() } ?: ""
                if (cleanEmail.isNotEmpty() && !cleanEmail.contains("@")) {
                    promise.reject("INVALID_INPUT", "Enter a valid email address or leave it blank.")
                    return@execute
                }

                val vault = readVaultJson()
                val accounts = vault.optJSONArray("offlineAccounts") ?: JSONArray()
                val existingIds = HashSet<String>()
                for (i in 0 until accounts.length()) {
                    val rec = accounts.optJSONObject(i) ?: continue
                    existingIds.add(rec.optString("accountId"))
                    if (rec.optString("username").equals(cleanUsername, ignoreCase = true)) {
                        promise.reject(
                            "ACCOUNT_EXISTS",
                            "Username @$cleanUsername already exists on this device.",
                        )
                        return@execute
                    }
                    if (cleanEmail.isNotEmpty() &&
                        rec.optString("email").equals(cleanEmail, ignoreCase = true)
                    ) {
                        promise.reject(
                            "ACCOUNT_EXISTS",
                            "An offline account with that email already exists on this device.",
                        )
                        return@execute
                    }
                }

                var accountId: String
                do {
                    accountId = generateAccountId()
                } while (existingIds.contains(accountId))

                val salt = ByteArray(SALT_BYTES)
                secureRandom.nextBytes(salt)
                val derived = pbkdf2(password, salt, PBKDF2_ITERATIONS)
                val nowIso = Instant.now().toString()
                val preset = avatarPresetId?.trim()?.takeIf { it.isNotEmpty() } ?: "emerald_studio"

                val newRecord = JSONObject().apply {
                    put("accountId", accountId)
                    put("displayName", cleanName)
                    put("username", cleanUsername)
                    put("email", cleanEmail)
                    put("avatarPresetId", preset)
                    put("createdAtIso", nowIso)
                    put("lastLoginAtIso", nowIso)
                    put("saltB64", Base64.encodeToString(salt, Base64.NO_WRAP))
                    put("passwordHashB64", Base64.encodeToString(derived, Base64.NO_WRAP))
                    put("iterations", PBKDF2_ITERATIONS)
                    put("failedAttempts", 0)
                    put("lockedUntilMs", 0L)
                }

                accounts.put(newRecord)
                vault.put("offlineAccounts", accounts)
                vault.put(
                    "activeSession",
                    JSONObject().apply {
                        put("accountId", accountId)
                        put("mode", "offline_local")
                        put("loggedInAtIso", nowIso)
                    },
                )
                writeVaultJson(vault)
                promise.resolve(buildPublicStateMap(vault))
            } catch (error: Exception) {
                VegaLog.w(TAG, "Failed creating offline account", error)
                promise.reject("ACCOUNT_CREATE_FAILED", error.message ?: "Unable to create offline account.")
            }
        }
    }

    @ReactMethod
    fun signInOfflineAccount(
        identifier: String,
        password: String,
        promise: Promise,
    ) {
        ioExecutor.execute {
            try {
                val rawId = identifier.trim()
                if (rawId.isEmpty()) {
                    promise.reject("INVALID_INPUT", "Enter your Account ID, username, or email.")
                    return@execute
                }
                if (password.isEmpty()) {
                    promise.reject("INVALID_INPUT", "Enter your password.")
                    return@execute
                }

                val normalizedHandle = rawId.removePrefix("@").lowercase(Locale.US)
                val normalizedAccountId = rawId.uppercase(Locale.US).replace(Regex("\\s+"), "")

                val vault = readVaultJson()
                val accounts = vault.optJSONArray("offlineAccounts") ?: JSONArray()
                var matchedIndex = -1
                var matchedObj: JSONObject? = null

                for (i in 0 until accounts.length()) {
                    val rec = accounts.optJSONObject(i) ?: continue
                    val accId = rec.optString("accountId").uppercase(Locale.US)
                    val uname = rec.optString("username").lowercase(Locale.US)
                    val email = rec.optString("email").lowercase(Locale.US)
                    if (accId == normalizedAccountId ||
                        uname == normalizedHandle ||
                        (email.isNotEmpty() && email == normalizedHandle)
                    ) {
                        matchedIndex = i
                        matchedObj = rec
                        break
                    }
                }

                if (matchedObj == null || matchedIndex < 0) {
                    promise.reject("INVALID_CREDENTIALS", "Account not found on this device.")
                    return@execute
                }

                val nowMs = System.currentTimeMillis()
                val lockedUntilMs = matchedObj.optLong("lockedUntilMs", 0L)
                if (lockedUntilMs > nowMs) {
                    val waitSec = ((lockedUntilMs - nowMs + 999L) / 1000L).coerceAtLeast(1L)
                    promise.reject(
                        "AUTH_RATE_LIMITED",
                        "Too many incorrect password attempts. Wait ${waitSec}s and try again.",
                    )
                    return@execute
                }

                val salt = Base64.decode(matchedObj.getString("saltB64"), Base64.NO_WRAP)
                val expectedHash = Base64.decode(matchedObj.getString("passwordHashB64"), Base64.NO_WRAP)
                val iterations = matchedObj.optInt("iterations", PBKDF2_ITERATIONS)
                    .coerceAtLeast(10_000)

                val candidateHash = pbkdf2(password, salt, iterations)
                if (!MessageDigest.isEqual(candidateHash, expectedHash)) {
                    val attempts = matchedObj.optInt("failedAttempts", 0) + 1
                    matchedObj.put("failedAttempts", attempts)
                    if (attempts >= MAX_FAILED_ATTEMPTS) {
                        matchedObj.put("lockedUntilMs", nowMs + LOCKOUT_DURATION_MS)
                        matchedObj.put("failedAttempts", 0)
                    }
                    accounts.put(matchedIndex, matchedObj)
                    vault.put("offlineAccounts", accounts)
                    writeVaultJson(vault)
                    promise.reject("INVALID_CREDENTIALS", "Incorrect password for this account.")
                    return@execute
                }

                val nowIso = Instant.now().toString()
                matchedObj.put("failedAttempts", 0)
                matchedObj.put("lockedUntilMs", 0L)
                matchedObj.put("lastLoginAtIso", nowIso)
                accounts.put(matchedIndex, matchedObj)
                vault.put("offlineAccounts", accounts)
                vault.put(
                    "activeSession",
                    JSONObject().apply {
                        put("accountId", matchedObj.getString("accountId"))
                        put("mode", "offline_local")
                        put("loggedInAtIso", nowIso)
                    },
                )
                writeVaultJson(vault)
                promise.resolve(buildPublicStateMap(vault))
            } catch (error: Exception) {
                VegaLog.w(TAG, "Offline sign-in failed", error)
                promise.reject("SIGN_IN_FAILED", error.message ?: "Unable to verify local credentials.")
            }
        }
    }

    @ReactMethod
    fun updateActiveOfflineProfile(
        displayName: String?,
        username: String?,
        email: String?,
        avatarPresetId: String?,
        customAvatarUri: String?,
        promise: Promise,
    ) {
        ioExecutor.execute {
            try {
                val vault = readVaultJson()
                val active = vault.optJSONObject("activeSession")
                val activeId = active?.optString("accountId").orEmpty()
                if (activeId.isEmpty() || active?.optString("mode") != "offline_local") {
                    promise.reject("NO_ACTIVE_ACCOUNT", "No signed-in offline account is active.")
                    return@execute
                }

                val accounts = vault.optJSONArray("offlineAccounts") ?: JSONArray()
                var targetIndex = -1
                var targetObj: JSONObject? = null
                for (i in 0 until accounts.length()) {
                    val rec = accounts.optJSONObject(i) ?: continue
                    if (rec.optString("accountId") == activeId) {
                        targetIndex = i
                        targetObj = rec
                        break
                    }
                }
                if (targetObj == null || targetIndex < 0) {
                    promise.reject("ACCOUNT_MISSING", "Active offline account record was not found.")
                    return@execute
                }

                if (displayName != null) {
                    val clean = displayName.trim()
                    if (clean.length < 2) {
                        promise.reject("INVALID_INPUT", "Display name must be at least 2 characters.")
                        return@execute
                    }
                    targetObj.put("displayName", clean)
                }

                if (username != null) {
                    val cleanUser = sanitizeUsername(username)
                    for (i in 0 until accounts.length()) {
                        if (i == targetIndex) continue
                        val other = accounts.optJSONObject(i) ?: continue
                        if (other.optString("username").equals(cleanUser, ignoreCase = true)) {
                            promise.reject("ACCOUNT_EXISTS", "Username @$cleanUser is already used.")
                            return@execute
                        }
                    }
                    targetObj.put("username", cleanUser)
                }

                if (email != null) {
                    val cleanEmail = email.trim().lowercase(Locale.US)
                    if (cleanEmail.isNotEmpty() && !cleanEmail.contains("@")) {
                        promise.reject("INVALID_INPUT", "Enter a valid email address.")
                        return@execute
                    }
                    if (cleanEmail.isNotEmpty()) {
                        for (i in 0 until accounts.length()) {
                            if (i == targetIndex) continue
                            val other = accounts.optJSONObject(i) ?: continue
                            if (other.optString("email").equals(cleanEmail, ignoreCase = true)) {
                                promise.reject("ACCOUNT_EXISTS", "That email is already used on this device.")
                                return@execute
                            }
                        }
                    }
                    targetObj.put("email", cleanEmail)
                }

                if (avatarPresetId != null && avatarPresetId.trim().isNotEmpty()) {
                    targetObj.put("avatarPresetId", avatarPresetId.trim())
                }
                if (customAvatarUri != null) {
                    targetObj.put("customAvatarUri", customAvatarUri.trim())
                }

                accounts.put(targetIndex, targetObj)
                vault.put("offlineAccounts", accounts)
                writeVaultJson(vault)
                promise.resolve(buildPublicStateMap(vault))
            } catch (error: Exception) {
                VegaLog.w(TAG, "Failed updating offline profile", error)
                promise.reject("PROFILE_UPDATE_FAILED", error.message ?: "Unable to update local profile.")
            }
        }
    }

    @ReactMethod
    fun changeOfflineAccountPassword(
        currentPassword: String,
        newPassword: String,
        promise: Promise,
    ) {
        ioExecutor.execute {
            try {
                if (newPassword.length < 6) {
                    promise.reject("INVALID_INPUT", "New password must be at least 6 characters.")
                    return@execute
                }
                val vault = readVaultJson()
                val active = vault.optJSONObject("activeSession")
                val activeId = active?.optString("accountId").orEmpty()
                if (activeId.isEmpty() || active?.optString("mode") != "offline_local") {
                    promise.reject("NO_ACTIVE_ACCOUNT", "Sign in to your offline account first.")
                    return@execute
                }

                val accounts = vault.optJSONArray("offlineAccounts") ?: JSONArray()
                var targetIndex = -1
                var targetObj: JSONObject? = null
                for (i in 0 until accounts.length()) {
                    val rec = accounts.optJSONObject(i) ?: continue
                    if (rec.optString("accountId") == activeId) {
                        targetIndex = i
                        targetObj = rec
                        break
                    }
                }
                if (targetObj == null || targetIndex < 0) {
                    promise.reject("ACCOUNT_MISSING", "Active offline account record not found.")
                    return@execute
                }

                val oldSalt = Base64.decode(targetObj.getString("saltB64"), Base64.NO_WRAP)
                val oldHash = Base64.decode(targetObj.getString("passwordHashB64"), Base64.NO_WRAP)
                val iterations = targetObj.optInt("iterations", PBKDF2_ITERATIONS)
                    .coerceAtLeast(10_000)
                val checkHash = pbkdf2(currentPassword, oldSalt, iterations)
                if (!MessageDigest.isEqual(checkHash, oldHash)) {
                    promise.reject("INVALID_CREDENTIALS", "Current password is incorrect.")
                    return@execute
                }

                val newSalt = ByteArray(SALT_BYTES)
                secureRandom.nextBytes(newSalt)
                val newHash = pbkdf2(newPassword, newSalt, PBKDF2_ITERATIONS)
                targetObj.put("saltB64", Base64.encodeToString(newSalt, Base64.NO_WRAP))
                targetObj.put("passwordHashB64", Base64.encodeToString(newHash, Base64.NO_WRAP))
                targetObj.put("iterations", PBKDF2_ITERATIONS)
                targetObj.put("failedAttempts", 0)
                targetObj.put("lockedUntilMs", 0L)

                accounts.put(targetIndex, targetObj)
                vault.put("offlineAccounts", accounts)
                writeVaultJson(vault)
                promise.resolve(true)
            } catch (error: Exception) {
                VegaLog.w(TAG, "Password change failed", error)
                promise.reject("PASSWORD_CHANGE_FAILED", error.message ?: "Unable to change local password.")
            }
        }
    }

    @ReactMethod
    fun deleteOfflineAccount(
        accountId: String,
        password: String,
        promise: Promise,
    ) {
        ioExecutor.execute {
            try {
                val targetId = accountId.trim().uppercase(Locale.US)
                val vault = readVaultJson()
                val accounts = vault.optJSONArray("offlineAccounts") ?: JSONArray()
                val kept = JSONArray()
                var matched: JSONObject? = null

                for (i in 0 until accounts.length()) {
                    val rec = accounts.optJSONObject(i) ?: continue
                    if (rec.optString("accountId").uppercase(Locale.US) == targetId) {
                        matched = rec
                    } else {
                        kept.put(rec)
                    }
                }

                if (matched == null) {
                    promise.reject("ACCOUNT_MISSING", "Offline account $targetId not found.")
                    return@execute
                }

                val salt = Base64.decode(matched.getString("saltB64"), Base64.NO_WRAP)
                val expectedHash = Base64.decode(matched.getString("passwordHashB64"), Base64.NO_WRAP)
                val iterations = matched.optInt("iterations", PBKDF2_ITERATIONS)
                    .coerceAtLeast(10_000)
                if (!MessageDigest.isEqual(pbkdf2(password, salt, iterations), expectedHash)) {
                    promise.reject("INVALID_CREDENTIALS", "Incorrect password. Account was not deleted.")
                    return@execute
                }

                vault.put("offlineAccounts", kept)
                val active = vault.optJSONObject("activeSession")
                if (active?.optString("accountId")?.uppercase(Locale.US) == targetId) {
                    vault.remove("activeSession")
                }
                writeVaultJson(vault)
                promise.resolve(buildPublicStateMap(vault))
            } catch (error: Exception) {
                VegaLog.w(TAG, "Delete offline account failed", error)
                promise.reject("ACCOUNT_DELETE_FAILED", error.message ?: "Unable to delete offline account.")
            }
        }
    }

    @ReactMethod
    fun signOut(promise: Promise) {
        ioExecutor.execute {
            try {
                val vault = readVaultJson()
                vault.remove("activeSession")
                vault.remove("onlineSession")
                writeVaultJson(vault)
                promise.resolve(buildPublicStateMap(vault))
            } catch (error: Exception) {
                VegaLog.w(TAG, "Sign-out failed", error)
                promise.reject("SIGN_OUT_FAILED", error.message ?: "Unable to sign out.")
            }
        }
    }

    private fun generateAccountId(): String {
        val randomBytes = ByteArray(8)
        secureRandom.nextBytes(randomBytes)
        val sb = StringBuilder(12)
        var buffer = 0
        var bitsLeft = 0
        for (b in randomBytes) {
            buffer = (buffer shl 8) or (b.toInt() and 0xFF)
            bitsLeft += 8
            while (bitsLeft >= 5 && sb.length < 12) {
                val idx = (buffer ushr (bitsLeft - 5)) and 0x1F
                bitsLeft -= 5
                sb.append(ID_ALPHABET[idx])
            }
        }
        val chars = sb.toString()
        return "AAK-${chars.substring(0, 4)}-${chars.substring(4, 8)}-${chars.substring(8, 12)}"
    }

    private fun sanitizeUsername(raw: String): String {
        val cleaned = raw
            .lowercase(Locale.US)
            .replace(Regex("[^a-z0-9_]"), "_")
            .replace(Regex("_+"), "_")
            .trim('_')
        return cleaned.take(20).ifEmpty { "aak_member" }
    }

    private fun pbkdf2(password: String, salt: ByteArray, iterations: Int): ByteArray {
        val chars = password.toCharArray()
        return try {
            val spec = PBEKeySpec(chars, salt, iterations, PBKDF2_KEY_BITS)
            SecretKeyFactory.getInstance(PBKDF2_ALGORITHM).generateSecret(spec).encoded
        } finally {
            chars.fill('\u0000')
        }
    }

    private fun vaultFile(): File = File(reactContext.filesDir, VAULT_FILE_NAME)

    private fun getOrCreateVaultKey(): SecretKey {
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

    private fun readVaultJson(): JSONObject {
        val file = vaultFile()
        if (!file.exists()) {
            return JSONObject().apply {
                put("schemaVersion", 1)
                put("offlineAccounts", JSONArray())
            }
        }
        val raw = file.readBytes()
        if (raw.size < 16 || raw[0] != VAULT_FORMAT_VERSION) {
            return JSONObject().apply {
                put("schemaVersion", 1)
                put("offlineAccounts", JSONArray())
            }
        }
        val ivLen = raw[1].toInt() and 0xFF
        if (ivLen < 12 || raw.size <= 2 + ivLen) {
            return JSONObject().apply {
                put("schemaVersion", 1)
                put("offlineAccounts", JSONArray())
            }
        }
        val iv = raw.copyOfRange(2, 2 + ivLen)
        val ciphertext = raw.copyOfRange(2 + ivLen, raw.size)

        val keyStore = KeyStore.getInstance(KEYSTORE_PROVIDER).apply { load(null) }
        val key = keyStore.getKey(KEYSTORE_ALIAS, null) as? SecretKey ?: return JSONObject().apply {
            put("schemaVersion", 1)
            put("offlineAccounts", JSONArray())
        }
        val cipher = Cipher.getInstance(AES_GCM_TRANSFORMATION)
        cipher.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(GCM_TAG_BITS, iv))
        cipher.updateAAD(VAULT_AAD)
        val plaintext = cipher.doFinal(ciphertext)
        return JSONObject(String(plaintext, Charsets.UTF_8))
    }

    private fun writeVaultJson(json: JSONObject) {
        val key = getOrCreateVaultKey()
        val cipher = Cipher.getInstance(AES_GCM_TRANSFORMATION)
        cipher.init(Cipher.ENCRYPT_MODE, key)
        cipher.updateAAD(VAULT_AAD)
        val iv = cipher.iv
        val ciphertext = cipher.doFinal(json.toString().toByteArray(Charsets.UTF_8))

        val outBuffer = ByteBuffer.allocate(2 + iv.size + ciphertext.size)
        outBuffer.put(VAULT_FORMAT_VERSION)
        outBuffer.put(iv.size.toByte())
        outBuffer.put(iv)
        outBuffer.put(ciphertext)

        val target = vaultFile()
        val temp = File(reactContext.filesDir, "$VAULT_FILE_NAME.tmp")
        temp.writeBytes(outBuffer.array())
        if (target.exists()) target.delete()
        if (!temp.renameTo(target)) {
            target.writeBytes(outBuffer.array())
            temp.delete()
        }
    }

    private fun buildPublicStateMap(vault: JSONObject): WritableMap {
        val accounts = vault.optJSONArray("offlineAccounts") ?: JSONArray()
        val activeSession = vault.optJSONObject("activeSession")
        val activeAccountId = activeSession?.optString("accountId").orEmpty()
        var activeProfileMap: WritableMap? = null

        val listArray: WritableArray = Arguments.createArray()
        for (i in 0 until accounts.length()) {
            val rec = accounts.optJSONObject(i) ?: continue
            val pubMap = toPublicProfileMap(rec, mode = "offline_local")
            listArray.pushMap(pubMap)
            if (rec.optString("accountId") == activeAccountId) {
                activeProfileMap = toPublicProfileMap(rec, mode = "offline_local")
            }
        }

        return Arguments.createMap().apply {
            if (activeProfileMap != null) {
                putMap("activeProfile", activeProfileMap)
            } else {
                putNull("activeProfile")
            }
            putArray("localAccounts", listArray)
        }
    }

    private fun toPublicProfileMap(rec: JSONObject, mode: String): WritableMap =
        Arguments.createMap().apply {
            putString("accountId", rec.optString("accountId"))
            putString("authMode", mode)
            putString("displayName", rec.optString("displayName"))
            putString("username", rec.optString("username"))
            putString("email", rec.optString("email"))
            putString("avatarPresetId", rec.optString("avatarPresetId", "emerald_studio"))
            val customUri = rec.optString("customAvatarUri")
            if (customUri.isNotEmpty()) {
                putString("customAvatarUri", customUri)
            } else {
                putNull("customAvatarUri")
            }
            putString("createdAtIso", rec.optString("createdAtIso"))
            putString("lastLoginAtIso", rec.optString("lastLoginAtIso"))
        }
}

class AccountVaultPackage : ReactPackage {
    override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
        listOf(AccountVaultModule(reactContext))

    override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
        emptyList()
}
