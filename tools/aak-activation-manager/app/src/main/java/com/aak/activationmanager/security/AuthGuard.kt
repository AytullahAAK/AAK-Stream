package com.aak.activationmanager.security

import android.os.Build
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity

/**
 * Capability proof minted exclusively after Android BiometricPrompt / Device Credential succeeds.
 * Cannot be constructed outside [AuthGuard].
 */
class OwnerAuthSession internal constructor() {
    private var active = true

    internal fun verifyActive() {
        check(active) { "Owner authentication session has expired." }
    }

    fun close() {
        active = false
    }
}

sealed class AuthAvailability {
    data object Ready : AuthAvailability()
    data class Blocked(val title: String, val message: String) : AuthAvailability()
}

/**
 * Strict owner authentication gate using Android BiometricPrompt + Device Credential.
 * NEVER silently bypasses authentication if biometric/device lock is missing, cancelled, or failed.
 */
object AuthGuard {

    private const val AUTHENTICATORS_API30 =
        BiometricManager.Authenticators.BIOMETRIC_STRONG or
            BiometricManager.Authenticators.BIOMETRIC_WEAK or
            BiometricManager.Authenticators.DEVICE_CREDENTIAL

    fun checkAvailability(activity: FragmentActivity): AuthAvailability {
        val manager = BiometricManager.from(activity)
        val status = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            manager.canAuthenticate(AUTHENTICATORS_API30)
        } else {
            @Suppress("DEPRECATION")
            manager.canAuthenticate(
                BiometricManager.Authenticators.BIOMETRIC_WEAK or
                    BiometricManager.Authenticators.DEVICE_CREDENTIAL
            )
        }

        return when (status) {
            BiometricManager.BIOMETRIC_SUCCESS -> AuthAvailability.Ready
            BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED -> AuthAvailability.Blocked(
                title = "Device Lock Required",
                message = "Owner authentication cannot be bypassed. Set a Screen Lock PIN, Pattern, Password, or Biometric in Android Settings before unlocking the vault or signing codes."
            )
            BiometricManager.BIOMETRIC_ERROR_NO_HARDWARE,
            BiometricManager.BIOMETRIC_ERROR_HW_UNAVAILABLE -> AuthAvailability.Blocked(
                title = "Authentication Unavailable",
                message = "No active biometric or device credential security provider is available on this device. Set up a system Screen Lock to continue."
            )
            else -> AuthAvailability.Blocked(
                title = "Security Check Failed",
                message = "Device security verification returned status $status. Enable a system Screen Lock or Biometric credential in Settings."
            )
        }
    }

    fun authenticateOwner(
        activity: FragmentActivity,
        title: String,
        subtitle: String,
        onAuthorized: (OwnerAuthSession) -> Unit,
        onDenied: (reason: String) -> Unit
    ) {
        when (val availability = checkAvailability(activity)) {
            is AuthAvailability.Blocked -> {
                onDenied(availability.message)
                return
            }
            AuthAvailability.Ready -> Unit
        }

        val executor = ContextCompat.getMainExecutor(activity)
        val prompt = BiometricPrompt(
            activity,
            executor,
            object : BiometricPrompt.AuthenticationCallback() {
                override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                    onAuthorized(OwnerAuthSession())
                }

                override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
                    val friendly = when (errorCode) {
                        BiometricPrompt.ERROR_USER_CANCELED,
                        BiometricPrompt.ERROR_CANCELED,
                        BiometricPrompt.ERROR_NEGATIVE_BUTTON ->
                            "Owner verification cancelled. No sensitive action was performed."
                        else -> "Owner verification failed: $errString"
                    }
                    onDenied(friendly)
                }

                override fun onAuthenticationFailed() {
                    // Android keeps the prompt open until max attempts or cancel; do not mint session.
                }
            }
        )

        val builder = BiometricPrompt.PromptInfo.Builder()
            .setTitle(title)
            .setSubtitle(subtitle)
            .setConfirmationRequired(true)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            builder.setAllowedAuthenticators(AUTHENTICATORS_API30)
        } else {
            @Suppress("DEPRECATION")
            builder.setDeviceCredentialAllowed(true)
        }

        prompt.authenticate(builder.build())
    }
}
