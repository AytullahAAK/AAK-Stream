package com.aak.activationmanager.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.aak.activationmanager.crypto.ActivationCodec
import com.aak.activationmanager.security.AuthAvailability
import com.aak.activationmanager.security.OwnerKeyVault
import com.aak.activationmanager.ui.theme.AakColors

@Composable
fun ManagerHomeScreen(
    requestInput: String,
    onRequestInputChange: (String) -> Unit,
    noteInput: String,
    onNoteInputChange: (String) -> Unit,
    parsedRequest: ActivationCodec.ParsedRequest?,
    parseError: String?,
    generatedActivation: ActivationCodec.GeneratedActivation?,
    actionError: String?,
    vaultStatus: OwnerKeyVault.VaultStatus,
    authAvailability: AuthAvailability,
    historyCount: Int,
    snackbarHostState: SnackbarHostState,
    onPasteRequest: () -> Unit,
    onSignActivation: () -> Unit,
    onOpenVault: () -> Unit,
    onOpenHistory: () -> Unit,
    onCopyActivation: (String) -> Unit,
    onShareActivation: (String) -> Unit
) {
    val canAttemptSign = authAvailability is AuthAvailability.Ready &&
        vaultStatus.isConfigured &&
        parsedRequest != null

    Scaffold(
        containerColor = AakColors.ObsidianBg,
        snackbarHost = { SnackbarHost(snackbarHostState) }
    ) { innerPadding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .background(
                    Brush.verticalGradient(
                        listOf(
                            Color(0xFF0E141F),
                            AakColors.ObsidianBg,
                            Color(0xFF07090D)
                        )
                    )
                )
                .statusBarsPadding()
                .navigationBarsPadding()
                .imePadding()
                .padding(innerPadding)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 18.dp, vertical = 14.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            // Top Header Bar
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(40.dp)
                            .clip(RoundedCornerShape(12.dp))
                            .background(AakColors.GoldSurface),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            imageVector = AakIcons.Shield,
                            contentDescription = null,
                            tint = AakColors.GoldAccent,
                            modifier = Modifier.size(22.dp)
                        )
                    }
                    Column {
                        Text(
                            text = "AAK Activation",
                            fontWeight = FontWeight.Bold,
                            fontSize = 18.sp,
                            color = AakColors.TextPrimary
                        )
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(5.dp)
                        ) {
                            Icon(
                                imageVector = AakIcons.WifiOff,
                                contentDescription = null,
                                tint = AakColors.EmeraldSuccess,
                                modifier = Modifier.size(12.dp)
                            )
                            Text(
                                text = "OWNER SIGNER • OFFLINE",
                                fontSize = 10.sp,
                                fontWeight = FontWeight.SemiBold,
                                letterSpacing = 0.7.sp,
                                color = AakColors.EmeraldSuccess
                            )
                        }
                    }
                }

                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Surface(
                        onClick = onOpenHistory,
                        shape = CircleShape,
                        color = AakColors.SurfaceElevated,
                        border = BorderStroke(1.dp, AakColors.BorderSubtle)
                    ) {
                        Box(modifier = Modifier.padding(10.dp)) {
                            BadgedBox(
                                badge = {
                                    if (historyCount > 0) {
                                        Badge(
                                            containerColor = AakColors.GoldAccent,
                                            contentColor = Color(0xFF171104)
                                        ) {
                                            Text(historyCount.coerceAtMost(99).toString(), fontSize = 10.sp)
                                        }
                                    }
                                }
                            ) {
                                Icon(
                                    imageVector = AakIcons.History,
                                    contentDescription = "History",
                                    tint = AakColors.TextPrimary,
                                    modifier = Modifier.size(20.dp)
                                )
                            }
                        }
                    }

                    Surface(
                        onClick = onOpenVault,
                        shape = RoundedCornerShape(999.dp),
                        color = if (vaultStatus.isConfigured) AakColors.EmeraldSurface else AakColors.AmberSurface,
                        border = BorderStroke(
                            1.dp,
                            if (vaultStatus.isConfigured) AakColors.EmeraldSuccess.copy(alpha = 0.45f)
                            else AakColors.AmberWarning.copy(alpha = 0.55f)
                        )
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 9.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(5.dp)
                        ) {
                            Icon(
                                imageVector = if (vaultStatus.isConfigured) AakIcons.Key else AakIcons.Lock,
                                contentDescription = "Key Vault",
                                tint = if (vaultStatus.isConfigured) AakColors.EmeraldSuccess else AakColors.AmberWarning,
                                modifier = Modifier.size(16.dp)
                            )
                            Text(
                                text = if (vaultStatus.isConfigured) "Vault" else "Import Key",
                                fontSize = 12.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = if (vaultStatus.isConfigured) AakColors.EmeraldSuccess else AakColors.AmberWarning
                            )
                        }
                    }
                }
            }

            // Hard security block banner when phone has no device lock/biometric
            if (authAvailability is AuthAvailability.Blocked) {
                Surface(
                    shape = RoundedCornerShape(16.dp),
                    color = AakColors.CrimsonSurface,
                    border = BorderStroke(1.dp, AakColors.CrimsonError.copy(alpha = 0.5f)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        modifier = Modifier.padding(14.dp),
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                        verticalAlignment = Alignment.Top
                    ) {
                        Icon(
                            imageVector = AakIcons.Lock,
                            contentDescription = null,
                            tint = AakColors.CrimsonError
                        )
                        Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                            Text(
                                text = authAvailability.title,
                                fontWeight = FontWeight.Bold,
                                fontSize = 14.sp,
                                color = AakColors.CrimsonError
                            )
                            Text(
                                text = authAvailability.message,
                                fontSize = 12.sp,
                                lineHeight = 17.sp,
                                color = AakColors.TextPrimary
                            )
                        }
                    }
                }
            } else if (!vaultStatus.isConfigured) {
                Surface(
                    onClick = onOpenVault,
                    shape = RoundedCornerShape(16.dp),
                    color = AakColors.AmberSurface,
                    border = BorderStroke(1.dp, AakColors.AmberWarning.copy(alpha = 0.45f)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        modifier = Modifier.padding(14.dp),
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(
                            imageVector = AakIcons.Key,
                            contentDescription = null,
                            tint = AakColors.AmberWarning
                        )
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "One-Time Key Import Needed",
                                fontWeight = FontWeight.Bold,
                                fontSize = 14.sp,
                                color = AakColors.TextPrimary
                            )
                            Text(
                                text = "Tap here to verify with your fingerprint/PIN and import your private PEM key into AndroidKeyStore.",
                                fontSize = 12.sp,
                                lineHeight = 17.sp,
                                color = AakColors.TextSecondary
                            )
                        }
                    }
                }
            }

            // Request Code Input Card
            Surface(
                shape = RoundedCornerShape(20.dp),
                color = AakColors.SurfaceCard,
                border = BorderStroke(1.dp, AakColors.BorderSubtle),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "User Request Code",
                            fontWeight = FontWeight.SemiBold,
                            fontSize = 15.sp,
                            color = AakColors.TextPrimary
                        )
                        Surface(
                            onClick = onPasteRequest,
                            shape = RoundedCornerShape(999.dp),
                            color = AakColors.GoldSurface,
                            border = BorderStroke(1.dp, AakColors.BorderGold)
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(5.dp)
                            ) {
                                Icon(
                                    imageVector = AakIcons.ContentPaste,
                                    contentDescription = null,
                                    tint = AakColors.GoldAccent,
                                    modifier = Modifier.size(14.dp)
                                )
                                Text(
                                    text = "Paste",
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = AakColors.GoldAccent
                                )
                            }
                        }
                    }

                    OutlinedTextField(
                        value = requestInput,
                        onValueChange = onRequestInputChange,
                        placeholder = {
                            Text(
                                "Paste AAKR-... or full chat message",
                                color = AakColors.TextMuted,
                                fontSize = 13.sp
                            )
                        },
                        trailingIcon = {
                            if (requestInput.isNotEmpty()) {
                                IconButton(onClick = { onRequestInputChange("") }) {
                                    Icon(
                                        imageVector = AakIcons.Clear,
                                        contentDescription = "Clear",
                                        tint = AakColors.TextSecondary
                                    )
                                }
                            }
                        },
                        textStyle = TextStyle(
                            fontFamily = FontFamily.Monospace,
                            fontSize = 13.sp,
                            lineHeight = 19.sp,
                            color = AakColors.TextPrimary
                        ),
                        minLines = 2,
                        maxLines = 4,
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(14.dp),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = AakColors.GoldAccent,
                            unfocusedBorderColor = AakColors.BorderSubtle,
                            focusedContainerColor = AakColors.ObsidianBg,
                            unfocusedContainerColor = AakColors.ObsidianBg
                        )
                    )

                    // Live parsed request validation status
                    when {
                        parsedRequest != null -> {
                            Surface(
                                shape = RoundedCornerShape(12.dp),
                                color = AakColors.EmeraldSurface,
                                border = BorderStroke(1.dp, AakColors.EmeraldSuccess.copy(alpha = 0.35f)),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 9.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Icon(
                                        imageVector = AakIcons.CheckCircle,
                                        contentDescription = null,
                                        tint = AakColors.EmeraldSuccess,
                                        modifier = Modifier.size(16.dp)
                                    )
                                    Column {
                                        Text(
                                            text = "Valid Request • Device FP ${parsedRequest.fingerprintShort}",
                                            fontSize = 12.sp,
                                            fontWeight = FontWeight.SemiBold,
                                            color = AakColors.EmeraldSuccess
                                        )
                                        Text(
                                            text = parsedRequest.canonicalRequestCode,
                                            fontFamily = FontFamily.Monospace,
                                            fontSize = 11.sp,
                                            color = AakColors.TextSecondary,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                    }
                                }
                            }
                        }

                        requestInput.isNotBlank() && parseError != null -> {
                            Surface(
                                shape = RoundedCornerShape(12.dp),
                                color = AakColors.CrimsonSurface,
                                border = BorderStroke(1.dp, AakColors.CrimsonError.copy(alpha = 0.4f)),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 9.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Icon(
                                        imageVector = AakIcons.ErrorOutline,
                                        contentDescription = null,
                                        tint = AakColors.CrimsonError,
                                        modifier = Modifier.size(16.dp)
                                    )
                                    Text(
                                        text = parseError,
                                        fontSize = 12.sp,
                                        color = AakColors.CrimsonError
                                    )
                                }
                            }
                        }
                    }

                    OutlinedTextField(
                        value = noteInput,
                        onValueChange = onNoteInputChange,
                        singleLine = true,
                        label = { Text("Customer / Device Note (Optional)") },
                        placeholder = { Text("e.g. Rahim • Galaxy S24") },
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(14.dp),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = AakColors.GoldAccent,
                            unfocusedBorderColor = AakColors.BorderSubtle,
                            focusedContainerColor = AakColors.ObsidianBg,
                            unfocusedContainerColor = AakColors.ObsidianBg,
                            focusedLabelColor = AakColors.GoldAccent,
                            unfocusedLabelColor = AakColors.TextSecondary
                        )
                    )
                }
            }

            // Primary Thumb-Zone Biometric Sign Button
            Button(
                onClick = onSignActivation,
                enabled = canAttemptSign,
                modifier = Modifier
                    .fillMaxWidth()
                    .height(56.dp),
                shape = RoundedCornerShape(16.dp),
                colors = ButtonDefaults.buttonColors(
                    containerColor = AakColors.GoldAccent,
                    contentColor = Color(0xFF171104),
                    disabledContainerColor = AakColors.SurfaceElevated,
                    disabledContentColor = AakColors.TextMuted
                )
            ) {
                Icon(
                    imageVector = AakIcons.Fingerprint,
                    contentDescription = null,
                    modifier = Modifier.size(22.dp)
                )
                Spacer(Modifier.width(10.dp))
                Text(
                    text = "Authenticate & Sign Activation",
                    fontSize = 15.sp,
                    fontWeight = FontWeight.Bold
                )
            }

            actionError?.let { err ->
                Surface(
                    shape = RoundedCornerShape(14.dp),
                    color = AakColors.CrimsonSurface,
                    border = BorderStroke(1.dp, AakColors.CrimsonError.copy(alpha = 0.45f)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        text = err,
                        color = AakColors.CrimsonError,
                        fontSize = 13.sp,
                        modifier = Modifier.padding(14.dp)
                    )
                }
            }

            // Generated Activation Code Card
            generatedActivation?.let { result ->
                Surface(
                    shape = RoundedCornerShape(20.dp),
                    color = AakColors.SurfaceCard,
                    border = BorderStroke(1.dp, AakColors.BorderGold),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Icon(
                                    imageVector = AakIcons.VerifiedUser,
                                    contentDescription = null,
                                    tint = AakColors.EmeraldSuccess,
                                    modifier = Modifier.size(18.dp)
                                )
                                Text(
                                    text = "Activation Code Ready",
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 15.sp,
                                    color = AakColors.TextPrimary
                                )
                            }
                            Text(
                                text = "${result.issuedDateIso} (Day ${result.issuedDays})",
                                fontSize = 11.sp,
                                color = AakColors.TextSecondary
                            )
                        }

                        Surface(
                            shape = RoundedCornerShape(14.dp),
                            color = AakColors.ObsidianBg,
                            border = BorderStroke(1.dp, AakColors.BorderSubtle),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(
                                text = result.activationCode,
                                fontFamily = FontFamily.Monospace,
                                fontSize = 13.sp,
                                lineHeight = 20.sp,
                                color = AakColors.GoldAccent,
                                modifier = Modifier.padding(14.dp)
                            )
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            OutlinedButton(
                                onClick = { onCopyActivation(result.activationCode) },
                                modifier = Modifier
                                    .weight(1f)
                                    .height(48.dp),
                                shape = RoundedCornerShape(12.dp),
                                border = BorderStroke(1.dp, AakColors.BorderSubtle),
                                colors = ButtonDefaults.outlinedButtonColors(contentColor = AakColors.TextPrimary)
                            ) {
                                Icon(AakIcons.ContentCopy, contentDescription = null, modifier = Modifier.size(18.dp))
                                Spacer(Modifier.width(8.dp))
                                Text("Copy", fontWeight = FontWeight.SemiBold)
                            }

                            Button(
                                onClick = { onShareActivation(result.activationCode) },
                                modifier = Modifier
                                    .weight(1f)
                                    .height(48.dp),
                                shape = RoundedCornerShape(12.dp),
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = AakColors.EmeraldSuccess,
                                    contentColor = Color(0xFF041C13)
                                )
                            ) {
                                Icon(AakIcons.Share, contentDescription = null, modifier = Modifier.size(18.dp))
                                Spacer(Modifier.width(8.dp))
                                Text("Share Back", fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                }
            }

            Spacer(Modifier.height(8.dp))
        }
    }
}
