package com.aak.activationmanager.ui

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.aak.activationmanager.security.OwnerKeyVault
import com.aak.activationmanager.ui.theme.AakColors
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun KeyVaultSheet(
    vaultStatus: OwnerKeyVault.VaultStatus,
    onDismiss: () -> Unit,
    onSecureScreenChanged: (Boolean) -> Unit,
    onImportPem: (String, onResult: (Result<OwnerKeyVault.VaultStatus>) -> Unit) -> Unit,
    onDeleteVaultKey: (onResult: (Result<OwnerKeyVault.VaultStatus>) -> Unit) -> Unit
) {
    val context = LocalContext.current
    val clipboard = LocalClipboardManager.current
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)

    var pemInput by remember { mutableStateOf("") }
    var revealPem by remember { mutableStateOf(false) }
    var feedbackError by remember { mutableStateOf<String?>(null) }
    var feedbackSuccess by remember { mutableStateOf<String?>(null) }
    var showDeleteConfirm by remember { mutableStateOf(false) }

    // Prevent screenshots / recent-apps thumbnail capture while vault sheet is open
    DisposableEffect(Unit) {
        onSecureScreenChanged(true)
        onDispose {
            pemInput = ""
            onSecureScreenChanged(false)
        }
    }

    val pemFilePicker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenDocument()
    ) { uri ->
        if (uri == null) return@rememberLauncherForActivityResult
        feedbackError = null
        feedbackSuccess = null
        try {
            val content = context.contentResolver.openInputStream(uri)?.use { stream ->
                stream.bufferedReader(Charsets.UTF_8).readText()
            } ?: throw IllegalStateException("Could not open selected file.")
            pemInput = content
        } catch (e: Exception) {
            feedbackError = e.message ?: "Failed to read selected key file."
        }
    }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        containerColor = AakColors.SurfaceCard,
        contentColor = AakColors.TextPrimary
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .navigationBarsPadding()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp)
                .padding(bottom = 24.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Icon(
                    imageVector = AakIcons.Shield,
                    contentDescription = null,
                    tint = AakColors.GoldAccent,
                    modifier = Modifier.size(24.dp)
                )
                Column {
                    Text(
                        text = "Owner Private Key Vault",
                        fontWeight = FontWeight.Bold,
                        fontSize = 18.sp,
                        color = AakColors.TextPrimary
                    )
                    Text(
                        text = "AndroidKeyStore AES-256-GCM • Screenshot Protected",
                        fontSize = 12.sp,
                        color = AakColors.TextSecondary
                    )
                }
            }

            // Current status card
            Surface(
                shape = RoundedCornerShape(14.dp),
                color = if (vaultStatus.isConfigured) AakColors.EmeraldSurface else AakColors.AmberSurface,
                border = BorderStroke(
                    1.dp,
                    if (vaultStatus.isConfigured) AakColors.EmeraldSuccess.copy(alpha = 0.35f)
                    else AakColors.AmberWarning.copy(alpha = 0.35f)
                )
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(14.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Icon(
                        imageVector = if (vaultStatus.isConfigured) AakIcons.CheckCircle else AakIcons.WarningAmber,
                        contentDescription = null,
                        tint = if (vaultStatus.isConfigured) AakColors.EmeraldSuccess else AakColors.AmberWarning
                    )
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = if (vaultStatus.isConfigured) "Private Key Active & Verified"
                            else "No Private Key Imported",
                            fontWeight = FontWeight.SemiBold,
                            fontSize = 14.sp,
                            color = AakColors.TextPrimary
                        )
                        val detail = if (vaultStatus.isConfigured) {
                            val storageType = if (vaultStatus.hardwareBacked) "Hardware TEE/StrongBox" else "AndroidKeyStore Encrypted"
                            val importedDate = vaultStatus.importedAtMs?.let {
                                SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.US).format(Date(it))
                            } ?: "Saved"
                            "$storageType • $importedDate"
                        } else {
                            "Import your PKCS#8 aak-activation-private.pem once. It is validated against AAK Stream's public key before saving."
                        }
                        Text(
                            text = detail,
                            fontSize = 12.sp,
                            color = AakColors.TextSecondary
                        )
                    }
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                OutlinedButton(
                    onClick = { pemFilePicker.launch(arrayOf("*/*")) },
                    modifier = Modifier.weight(1f),
                    border = BorderStroke(1.dp, AakColors.BorderSubtle),
                    colors = ButtonDefaults.outlinedButtonColors(contentColor = AakColors.TextPrimary)
                ) {
                    Icon(AakIcons.FileOpen, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Pick .pem File", fontSize = 13.sp)
                }

                OutlinedButton(
                    onClick = {
                        feedbackError = null
                        feedbackSuccess = null
                        val clipText = clipboard.getText()?.text.orEmpty()
                        if (clipText.isBlank()) {
                            feedbackError = "Clipboard is empty."
                        } else {
                            pemInput = clipText
                        }
                    },
                    modifier = Modifier.weight(1f),
                    border = BorderStroke(1.dp, AakColors.BorderSubtle),
                    colors = ButtonDefaults.outlinedButtonColors(contentColor = AakColors.TextPrimary)
                ) {
                    Icon(AakIcons.ContentPaste, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Paste PEM", fontSize = 13.sp)
                }
            }

            OutlinedTextField(
                value = pemInput,
                onValueChange = {
                    pemInput = it
                    feedbackError = null
                    feedbackSuccess = null
                },
                label = { Text("PKCS#8 Private Key PEM (-----BEGIN PRIVATE KEY-----)") },
                placeholder = { Text("-----BEGIN PRIVATE KEY-----\n...") },
                modifier = Modifier
                    .fillMaxWidth()
                    .height(148.dp),
                textStyle = TextStyle(
                    fontFamily = FontFamily.Monospace,
                    fontSize = 12.sp,
                    color = AakColors.TextPrimary
                ),
                visualTransformation = if (revealPem) VisualTransformation.None else PasswordVisualTransformation(),
                trailingIcon = {
                    IconButton(onClick = { revealPem = !revealPem }) {
                        Icon(
                            imageVector = if (revealPem) AakIcons.VisibilityOff else AakIcons.Visibility,
                            contentDescription = if (revealPem) "Hide PEM" else "Reveal PEM",
                            tint = AakColors.TextSecondary
                        )
                    }
                },
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = AakColors.GoldAccent,
                    unfocusedBorderColor = AakColors.BorderSubtle,
                    focusedContainerColor = AakColors.ObsidianBg,
                    unfocusedContainerColor = AakColors.ObsidianBg,
                    focusedLabelColor = AakColors.GoldAccent,
                    unfocusedLabelColor = AakColors.TextSecondary
                ),
                shape = RoundedCornerShape(14.dp)
            )

            feedbackError?.let { msg ->
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = AakColors.CrimsonSurface,
                    border = BorderStroke(1.dp, AakColors.CrimsonError.copy(alpha = 0.4f))
                ) {
                    Text(
                        text = msg,
                        color = AakColors.CrimsonError,
                        fontSize = 12.sp,
                        modifier = Modifier.padding(12.dp)
                    )
                }
            }

            feedbackSuccess?.let { msg ->
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = AakColors.EmeraldSurface,
                    border = BorderStroke(1.dp, AakColors.EmeraldSuccess.copy(alpha = 0.4f))
                ) {
                    Text(
                        text = msg,
                        color = AakColors.EmeraldSuccess,
                        fontSize = 12.sp,
                        modifier = Modifier.padding(12.dp)
                    )
                }
            }

            Button(
                onClick = {
                    feedbackError = null
                    feedbackSuccess = null
                    onImportPem(pemInput) { result ->
                        result.onSuccess {
                            pemInput = ""
                            feedbackSuccess = "Verified against AAK Stream public key and sealed in AndroidKeyStore AES-256-GCM. Delete any temporary .pem copy from Downloads."
                        }.onFailure { err ->
                            feedbackError = err.message ?: "Key import failed."
                        }
                    }
                },
                enabled = pemInput.isNotBlank(),
                modifier = Modifier
                    .fillMaxWidth()
                    .height(52.dp),
                shape = RoundedCornerShape(14.dp),
                colors = ButtonDefaults.buttonColors(
                    containerColor = AakColors.GoldAccent,
                    contentColor = Color(0xFF171104)
                )
            ) {
                Icon(AakIcons.Key, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(8.dp))
                Text(
                    text = if (vaultStatus.isConfigured) "Verify & Replace Key" else "Verify & Save to Vault",
                    fontWeight = FontWeight.Bold
                )
            }

            if (vaultStatus.isConfigured) {
                TextButton(
                    onClick = { showDeleteConfirm = true },
                    modifier = Modifier.align(Alignment.CenterHorizontally),
                    colors = ButtonDefaults.textButtonColors(contentColor = AakColors.CrimsonError)
                ) {
                    Icon(AakIcons.DeleteForever, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Wipe Stored Key from Device")
                }
            }
        }
    }

    if (showDeleteConfirm) {
        AlertDialog(
            onDismissRequest = { showDeleteConfirm = false },
            containerColor = AakColors.SurfaceElevated,
            title = { Text("Wipe Private Key?", color = AakColors.TextPrimary) },
            text = {
                Text(
                    "This deletes the encrypted private key and its AndroidKeyStore wrapper key from this phone. You will need your offline PEM backup to sign codes again.",
                    color = AakColors.TextSecondary
                )
            },
            confirmButton = {
                TextButton(
                    onClick = {
                        showDeleteConfirm = false
                        onDeleteVaultKey { result ->
                            result.onSuccess {
                                feedbackSuccess = "Vault wiped cleanly."
                                feedbackError = null
                            }.onFailure { err ->
                                feedbackError = err.message
                            }
                        }
                    },
                    colors = ButtonDefaults.textButtonColors(contentColor = AakColors.CrimsonError)
                ) {
                    Text("Wipe Key")
                }
            },
            dismissButton = {
                TextButton(onClick = { showDeleteConfirm = false }) {
                    Text("Cancel", color = AakColors.TextSecondary)
                }
            }
        )
    }
}
