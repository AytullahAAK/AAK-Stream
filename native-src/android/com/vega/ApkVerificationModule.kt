package com.vega

import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.content.pm.SigningInfo
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.uimanager.ViewManager
import java.io.File
import java.io.FileInputStream
import java.security.MessageDigest
import java.util.Locale
import java.util.concurrent.Executors

/**
 * Verifies downloaded AAK Stream update APKs before Android's PackageInstaller
 * can ever be launched. Enforces package ID, version code progression,
 * archive integrity, optional SHA-256 digest, and separated Debug/Release
 * signing certificate checks. Deletes rejected APKs automatically.
 */
class ApkVerificationModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    companion object {
        const val NAME = "ApkVerification"
        private const val TAG = "ApkVerification"
        private const val EXPECTED_PACKAGE_ID = "com.aak.stream"
        private const val PINNED_RELEASE_CERT_SHA256 =
            "8a15166553e180e45638e61419710a855b7cb6318d8ba428de7ef0b7c87d7f8c"
        private const val UPDATE_SUBDIR_NAME = "app-updates"
        private const val STALE_MAX_AGE_MS = 48L * 60L * 60L * 1000L
        private const val MIN_APK_BYTES = 1024L

        private val UPDATE_CACHE_FILE_REGEX = Regex("^update-.*\\.apk(\\.tmp)?$", RegexOption.IGNORE_CASE)

        private val ioExecutor = Executors.newSingleThreadExecutor { runnable ->
            Thread(runnable, "aak-apk-verify").apply { isDaemon = true }
        }
    }

    override fun getName(): String = NAME

    @ReactMethod
    fun verifyApk(rawPath: String, expectedSha256: String?, promise: Promise) {
        ioExecutor.execute {
            val apkFile = resolveLocalFile(rawPath)
            try {
                if (!apkFile.exists() || !apkFile.isFile || apkFile.length() < MIN_APK_BYTES) {
                    safeDelete(apkFile)
                    promise.reject(
                        "CORRUPT_APK",
                        "Update APK file is missing, incomplete, or corrupted.",
                    )
                    return@execute
                }

                if (!hasZipHeader(apkFile)) {
                    safeDelete(apkFile)
                    promise.reject(
                        "CORRUPT_APK",
                        "Downloaded file is not a valid Android APK archive.",
                    )
                    return@execute
                }

                val actualFileSha256 = sha256FileHex(apkFile)
                val normalizedExpected = normalizeSha256(expectedSha256)
                if (normalizedExpected != null && actualFileSha256 != normalizedExpected) {
                    safeDelete(apkFile)
                    promise.reject(
                        "CHECKSUM_MISMATCH",
                        "Update APK checksum verification failed. Corrupted file removed.",
                    )
                    return@execute
                }

                val pm = reactContext.packageManager
                val installedPackage = reactContext.packageName
                val installedInfo = pm.getPackageInfo(
                    installedPackage,
                    PackageManager.GET_SIGNING_CERTIFICATES,
                )

                val archiveInfo = pm.getPackageArchiveInfo(
                    apkFile.absolutePath,
                    PackageManager.GET_SIGNING_CERTIFICATES,
                )

                if (archiveInfo == null) {
                    safeDelete(apkFile)
                    promise.reject(
                        "CORRUPT_APK",
                        "Unable to parse APK package manifest or signing block.",
                    )
                    return@execute
                }

                val apkPackageName = archiveInfo.packageName.orEmpty()
                if (apkPackageName != EXPECTED_PACKAGE_ID || apkPackageName != installedPackage) {
                    safeDelete(apkFile)
                    promise.reject(
                        "INVALID_PACKAGE",
                        "Update package ID \"$apkPackageName\" does not match $EXPECTED_PACKAGE_ID.",
                    )
                    return@execute
                }

                val installedVersionCode = installedInfo.longVersionCode
                val apkVersionCode = archiveInfo.longVersionCode
                if (apkVersionCode <= installedVersionCode) {
                    safeDelete(apkFile)
                    promise.reject(
                        "INVALID_VERSION",
                        "Update version ($apkVersionCode) must be newer than installed version ($installedVersionCode).",
                    )
                    return@execute
                }

                val installedSigners = extractSignerSha256(installedInfo.signingInfo)
                val apkSigningInfo = archiveInfo.signingInfo
                if (apkSigningInfo == null || apkSigningInfo.hasMultipleSigners()) {
                    safeDelete(apkFile)
                    promise.reject(
                        "INVALID_SIGNATURE",
                        "Update APK signing metadata is missing or invalid.",
                    )
                    return@execute
                }

                val apkSigners = extractSignerSha256(apkSigningInfo)
                if (apkSigners.isEmpty() || installedSigners.isEmpty()) {
                    safeDelete(apkFile)
                    promise.reject(
                        "INVALID_SIGNATURE",
                        "No valid signing certificate found in APK.",
                    )
                    return@execute
                }

                val isDebugBuild = BuildConfig.DEBUG
                val certValid = if (!isDebugBuild) {
                    // Release builds strictly trust ONLY the pinned AAK Stream release certificate.
                    apkSigners.all { it == PINNED_RELEASE_CERT_SHA256 } &&
                        installedSigners.any { it == PINNED_RELEASE_CERT_SHA256 }
                } else {
                    // Debug builds verify against the installed debug cert and never trust Release APKs.
                    apkSigners.none { it == PINNED_RELEASE_CERT_SHA256 } &&
                        installedSigners.none { it == PINNED_RELEASE_CERT_SHA256 } &&
                        apkSigners == installedSigners
                }

                if (!certValid) {
                    safeDelete(apkFile)
                    promise.reject(
                        "INVALID_SIGNATURE",
                        if (isDebugBuild) {
                            "Update APK does not match this debug build's signing certificate."
                        } else {
                            "Update APK failed trusted Release Certificate verification and was removed."
                        },
                    )
                    return@execute
                }

                val result = Arguments.createMap().apply {
                    putBoolean("verified", true)
                    putString("packageName", apkPackageName)
                    putDouble("versionCode", apkVersionCode.toDouble())
                    putString("versionName", archiveInfo.versionName ?: "")
                    putString("sha256", actualFileSha256)
                    putString("signerSha256", apkSigners.first())
                    putBoolean("isDebugBuild", isDebugBuild)
                }
                promise.resolve(result)
            } catch (error: VerificationRejectException) {
                safeDelete(apkFile)
                promise.reject(error.code, error.message)
            } catch (error: Exception) {
                VegaLog.w(TAG, "APK verification failed unexpectedly", error)
                safeDelete(apkFile)
                promise.reject(
                    "VERIFICATION_ERROR",
                    error.message ?: "Could not verify update APK.",
                )
            }
        }
    }

    @ReactMethod
    fun cleanupStaleUpdateApks(activeFilePath: String?, promise: Promise) {
        ioExecutor.execute {
            try {
                val activeCanonical = activeFilePath
                    ?.takeIf { it.isNotBlank() }
                    ?.let { runCatching { resolveLocalFile(it).canonicalPath }.getOrNull() }

                val pm = reactContext.packageManager
                val installedInfo = runCatching {
                    pm.getPackageInfo(
                        reactContext.packageName,
                        PackageManager.GET_SIGNING_CERTIFICATES,
                    )
                }.getOrNull()
                val installedVersionCode = installedInfo?.longVersionCode ?: Long.MAX_VALUE
                val installedSigners = extractSignerSha256(installedInfo?.signingInfo)
                val isDebugBuild = BuildConfig.DEBUG
                val cutoffMs = System.currentTimeMillis() - STALE_MAX_AGE_MS

                var deletedCount = 0
                val candidates = collectUpdateCacheFiles()
                for (file in candidates) {
                    val canonical = runCatching { file.canonicalPath }.getOrNull()
                    if (activeCanonical != null && canonical == activeCanonical) {
                        continue
                    }

                    val shouldDelete = shouldPurgeCachedFile(
                        file = file,
                        cutoffMs = cutoffMs,
                        pm = pm,
                        installedVersionCode = installedVersionCode,
                        installedSigners = installedSigners,
                        isDebugBuild = isDebugBuild,
                    )
                    if (shouldDelete && safeDelete(file)) {
                        deletedCount++
                    }
                }

                promise.resolve(deletedCount)
            } catch (error: Exception) {
                VegaLog.w(TAG, "Stale update APK cleanup failed", error)
                promise.resolve(0)
            }
        }
    }

    private fun shouldPurgeCachedFile(
        file: File,
        cutoffMs: Long,
        pm: PackageManager,
        installedVersionCode: Long,
        installedSigners: List<String>,
        isDebugBuild: Boolean,
    ): Boolean {
        if (!file.isFile) return false
        val nameLower = file.name.lowercase(Locale.US)
        if (nameLower.endsWith(".tmp") || !nameLower.endsWith(".apk")) return true
        if (file.length() < MIN_APK_BYTES || file.lastModified() < cutoffMs) return true
        if (!hasZipHeader(file)) return true

        val info = runCatching {
            pm.getPackageArchiveInfo(
                file.absolutePath,
                PackageManager.GET_SIGNING_CERTIFICATES,
            )
        }.getOrNull() ?: return true

        if (info.packageName != EXPECTED_PACKAGE_ID) return true
        if (info.longVersionCode <= installedVersionCode) return true

        val signers = extractSignerSha256(info.signingInfo)
        if (signers.isEmpty()) return true

        return if (!isDebugBuild) {
            !signers.all { it == PINNED_RELEASE_CERT_SHA256 }
        } else {
            signers.any { it == PINNED_RELEASE_CERT_SHA256 } || signers != installedSigners
        }
    }

    private fun collectUpdateCacheFiles(): List<File> {
        val out = ArrayList<File>()
        val cacheDir = reactContext.cacheDir
        cacheDir.listFiles()?.forEach { child ->
            if (child.isFile && UPDATE_CACHE_FILE_REGEX.matches(child.name)) {
                out.add(child)
            }
        }
        val updatesSubdir = File(cacheDir, UPDATE_SUBDIR_NAME)
        if (updatesSubdir.isDirectory) {
            updatesSubdir.listFiles()?.forEach { child ->
                if (child.isFile) out.add(child)
            }
        }
        return out
    }

    private class VerificationRejectException(val code: String, message: String) :
        IllegalArgumentException(message)

    private fun resolveLocalFile(rawPath: String): File {
        val cleaned = rawPath.trim().removePrefix("file://")
        if (cleaned.isEmpty()) {
            throw VerificationRejectException("INVALID_PATH", "APK path cannot be empty.")
        }
        return File(cleaned)
    }

    private fun hasZipHeader(file: File): Boolean {
        return runCatching {
            FileInputStream(file).use { input ->
                val header = ByteArray(4)
                val read = input.read(header)
                read == 4 &&
                    header[0] == 0x50.toByte() &&
                    header[1] == 0x4B.toByte() &&
                    header[2] == 0x03.toByte() &&
                    header[3] == 0x04.toByte()
            }
        }.getOrDefault(false)
    }

    private fun sha256FileHex(file: File): String {
        val digest = MessageDigest.getInstance("SHA-256")
        val buffer = ByteArray(16 * 1024)
        FileInputStream(file).use { input ->
            while (true) {
                val read = input.read(buffer)
                if (read <= 0) break
                digest.update(buffer, 0, read)
            }
        }
        return bytesToHex(digest.digest())
    }

    private fun extractSignerSha256(signingInfo: SigningInfo?): List<String> {
        if (signingInfo == null) return emptyList()
        val signatures = signingInfo.apkContentsSigners ?: return emptyList()
        val md = MessageDigest.getInstance("SHA-256")
        return signatures.map { sig ->
            md.reset()
            bytesToHex(md.digest(sig.toByteArray()))
        }
    }

    private fun normalizeSha256(raw: String?): String? {
        if (raw.isNullOrBlank()) return null
        val cleaned = raw
            .trim()
            .lowercase(Locale.US)
            .removePrefix("sha256:")
            .replace(":", "")
            .replace(" ", "")
        return cleaned.takeIf { it.length == 64 && it.all { ch -> ch in '0'..'9' || ch in 'a'..'f' } }
            ?: throw VerificationRejectException(
                "INVALID_CHECKSUM_FORMAT",
                "Expected SHA-256 digest format is invalid.",
            )
    }

    private fun bytesToHex(bytes: ByteArray): String =
        bytes.joinToString("") { String.format(Locale.US, "%02x", it.toInt() and 0xFF) }

    private fun safeDelete(file: File): Boolean =
        runCatching { !file.exists() || file.delete() }.getOrDefault(false)
}

class ApkVerificationPackage : ReactPackage {
    override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
        listOf(ApkVerificationModule(reactContext))

    override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
        emptyList()
}
