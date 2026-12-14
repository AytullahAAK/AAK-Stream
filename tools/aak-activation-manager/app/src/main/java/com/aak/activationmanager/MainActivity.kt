package com.aak.activationmanager

import android.content.Intent
import android.os.Bundle
import android.view.HapticFeedbackConstants
import android.view.WindowManager
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.material3.SnackbarHostState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.fragment.app.FragmentActivity
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import com.aak.activationmanager.crypto.ActivationCodec
import com.aak.activationmanager.data.ActivationHistoryStore
import com.aak.activationmanager.security.AuthAvailability
import com.aak.activationmanager.security.AuthGuard
import com.aak.activationmanager.security.OwnerKeyVault
import com.aak.activationmanager.ui.HistorySheet
import com.aak.activationmanager.ui.KeyVaultSheet
import com.aak.activationmanager.ui.ManagerHomeScreen
import com.aak.activationmanager.ui.theme.AakActivationTheme
import kotlinx.coroutines.launch

class MainActivity : FragmentActivity() {

    private lateinit var vault: OwnerKeyVault
    private lateinit var historyStore: ActivationHistoryStore

    private var sharedTextState = mutableStateOf("")

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()

        vault = OwnerKeyVault(applicationContext)
        historyStore = ActivationHistoryStore(applicationContext)
        consumeShareIntent(intent)

        setContent {
            AakActivationTheme {
                val scope = rememberCoroutineScope()
                val snackbarHostState = remember { SnackbarHostState() }

                val incomingShare by sharedTextState
                var requestInput by remember(incomingShare) { mutableStateOf(incomingShare) }
                var noteInput by remember { mutableStateOf("") }
                var generatedActivation by remember { mutableStateOf<ActivationCodec.GeneratedActivation?>(null) }
                var actionError by remember { mutableStateOf<String?>(null) }

                var vaultStatus by remember { mutableStateOf(vault.readStatus()) }
                var historyRecords by remember { mutableStateOf(historyStore.loadAll()) }
                var authAvailability by remember { mutableStateOf(AuthGuard.checkAvailability(this@MainActivity)) }

                var showVaultSheet by remember { mutableStateOf(false) }
                var showHistorySheet by remember { mutableStateOf(false) }

                // Refresh device lock availability when returning from system Settings
                androidx.compose.runtime.DisposableEffect(lifecycle) {
                    val observer = LifecycleEventObserver { _, event ->
                        if (event == Lifecycle.Event.ON_RESUME) {
                            authAvailability = AuthGuard.checkAvailability(this@MainActivity)
                            vaultStatus = vault.readStatus()
                        }
                    }
                    lifecycle.addObserver(observer)
                    onDispose { lifecycle.removeObserver(observer) }
                }

                val parsedTuple = remember(requestInput) {
                    if (requestInput.isBlank()) {
                        null to null
                    } else {
                        try {
                            ActivationCodec.parseRequestCode(requestInput) to null
                        } catch (e: Exception) {
                            null to (e.message ?: "Invalid request code")
                        }
                    }
                }

                val showToast: (String) -> Unit = { message ->
                    scope.launch { snackbarHostState.showSnackbar(message) }
                }

                val copyToClipboard: (String, String) -> Unit = { text, label ->
                    val manager = getSystemService(CLIPBOARD_SERVICE) as android.content.ClipboardManager
                    manager.setPrimaryClip(android.content.ClipData.newPlainText(label, text))
                    window?.decorView?.performHapticFeedback(HapticFeedbackConstants.CONFIRM)
                    showToast("$label copied to clipboard")
                }

                val shareText: (String) -> Unit = { code ->
                    val sendIntent = Intent(Intent.ACTION_SEND).apply {
                        type = "text/plain"
                        putExtra(Intent.EXTRA_TEXT, code)
                    }
                    startActivity(Intent.createChooser(sendIntent, "Send AAK Activation Code"))
                }

                ManagerHomeScreen(
                    requestInput = requestInput,
                    onRequestInputChange = {
                        requestInput = it
                        actionError = null
                        if (generatedActivation?.requestCode != it.trim()) {
                            generatedActivation = null
                        }
                    },
                    noteInput = noteInput,
                    onNoteInputChange = { noteInput = it },
                    parsedRequest = parsedTuple.first,
                    parseError = parsedTuple.second,
                    generatedActivation = generatedActivation,
                    actionError = actionError,
                    vaultStatus = vaultStatus,
                    authAvailability = authAvailability,
                    historyCount = historyRecords.size,
                    snackbarHostState = snackbarHostState,
                    onPasteRequest = {
                        val manager = getSystemService(CLIPBOARD_SERVICE) as android.content.ClipboardManager
                        val clip = manager.primaryClip?.getItemAt(0)?.coerceToText(this@MainActivity)?.toString().orEmpty()
                        if (clip.isBlank()) {
                            showToast("Clipboard is empty")
                        } else {
                            requestInput = ActivationCodec.extractRequestCandidate(clip)
                            actionError = null
                        }
                    },
                    onSignActivation = {
                        actionError = null
                        val currentInput = requestInput
                        AuthGuard.authenticateOwner(
                            activity = this@MainActivity,
                            title = "Authenticate Owner to Sign",
                            subtitle = "Verify identity to unlock private key & generate activation code",
                            onAuthorized = { session ->
                                try {
                                    val signed = vault.withDecryptedPrivateKey(session) { privateKey ->
                                        ActivationCodec.signRequestCode(
                                            requestInput = currentInput,
                                            privateKey = privateKey
                                        )
                                    }
                                    generatedActivation = signed
                                    historyRecords = historyStore.append(
                                        note = noteInput,
                                        requestCode = signed.requestCode,
                                        activationCode = signed.activationCode,
                                        deviceHashHex = signed.deviceHashHex,
                                        fingerprintShort = signed.fingerprintShort,
                                        issuedDays = signed.issuedDays
                                    )
                                    window?.decorView?.performHapticFeedback(HapticFeedbackConstants.CONFIRM)
                                } catch (e: Exception) {
                                    actionError = e.message ?: "Failed to sign activation code."
                                } finally {
                                    session.close()
                                }
                            },
                            onDenied = { reason ->
                                actionError = reason
                            }
                        )
                    },
                    onOpenVault = {
                        actionError = null
                        AuthGuard.authenticateOwner(
                            activity = this@MainActivity,
                            title = "Unlock Private Key Vault",
                            subtitle = "Owner verification required to inspect or import signing key",
                            onAuthorized = { session ->
                                // Close one-shot check; actual import/wipe performs its own fresh check
                                session.close()
                                showVaultSheet = true
                            },
                            onDenied = { reason ->
                                actionError = reason
                            }
                        )
                    },
                    onOpenHistory = {
                        showHistorySheet = true
                    },
                    onCopyActivation = { code -> copyToClipboard(code, "Activation code") },
                    onShareActivation = shareText
                )

                if (showVaultSheet) {
                    KeyVaultSheet(
                        vaultStatus = vaultStatus,
                        onDismiss = { showVaultSheet = false },
                        onSecureScreenChanged = { secure -> setWindowSecure(secure) },
                        onImportPem = { pem, onResult ->
                            AuthGuard.authenticateOwner(
                                activity = this@MainActivity,
                                title = if (vaultStatus.isConfigured) "Verify Owner to Replace Key" else "Verify Owner to Save Key",
                                subtitle = "Authenticate before encrypting private key into AndroidKeyStore",
                                onAuthorized = { session ->
                                    try {
                                        val updated = vault.importPrivateKeyPem(session, pem)
                                        vaultStatus = updated
                                        onResult(Result.success(updated))
                                    } catch (e: Exception) {
                                        onResult(Result.failure(e))
                                    } finally {
                                        session.close()
                                    }
                                },
                                onDenied = { reason ->
                                    onResult(Result.failure(SecurityException(reason)))
                                }
                            )
                        },
                        onDeleteVaultKey = { onResult ->
                            AuthGuard.authenticateOwner(
                                activity = this@MainActivity,
                                title = "Verify Owner to Wipe Key",
                                subtitle = "Authenticate to permanently remove the private key from this device",
                                onAuthorized = { session ->
                                    try {
                                        val updated = vault.deleteVaultKey(session)
                                        vaultStatus = updated
                                        onResult(Result.success(updated))
                                    } catch (e: Exception) {
                                        onResult(Result.failure(e))
                                    } finally {
                                        session.close()
                                    }
                                },
                                onDenied = { reason ->
                                    onResult(Result.failure(SecurityException(reason)))
                                }
                            )
                        }
                    )
                }

                if (showHistorySheet) {
                    HistorySheet(
                        records = historyRecords,
                        onDismiss = { showHistorySheet = false },
                        onCopyCode = { code -> copyToClipboard(code, "Activation code") },
                        onShareCode = shareText,
                        onClearHistory = {
                            historyRecords = historyStore.clearAll()
                            showToast("Local history cleared")
                        }
                    )
                }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        consumeShareIntent(intent)
    }

    private fun consumeShareIntent(intent: Intent?) {
        if (intent?.action == Intent.ACTION_SEND && intent.type == "text/plain") {
            val shared = intent.getStringExtra(Intent.EXTRA_TEXT).orEmpty()
            if (shared.isNotBlank()) {
                sharedTextState.value = ActivationCodec.extractRequestCandidate(shared)
            }
        }
    }

    private fun setWindowSecure(secure: Boolean) {
        if (secure) {
            window.setFlags(
                WindowManager.LayoutParams.FLAG_SECURE,
                WindowManager.LayoutParams.FLAG_SECURE
            )
        } else {
            window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
        }
    }
}
