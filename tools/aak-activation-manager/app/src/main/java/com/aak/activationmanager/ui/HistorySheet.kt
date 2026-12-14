package com.aak.activationmanager.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.aak.activationmanager.data.ActivationRecord
import com.aak.activationmanager.ui.theme.AakColors
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HistorySheet(
    records: List<ActivationRecord>,
    onDismiss: () -> Unit,
    onCopyCode: (String) -> Unit,
    onShareCode: (String) -> Unit,
    onClearHistory: () -> Unit
) {
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    var showClearConfirm by remember { mutableStateOf(false) }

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
                .padding(horizontal = 20.dp)
                .padding(bottom = 24.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Icon(
                        imageVector = AakIcons.History,
                        contentDescription = null,
                        tint = AakColors.GoldAccent
                    )
                    Column {
                        Text(
                            text = "Local Activation History",
                            fontWeight = FontWeight.Bold,
                            fontSize = 18.sp,
                            color = AakColors.TextPrimary
                        )
                        Text(
                            text = "${records.size} signed license(s) stored on device",
                            fontSize = 12.sp,
                            color = AakColors.TextSecondary
                        )
                    }
                }

                if (records.isNotEmpty()) {
                    TextButton(
                        onClick = { showClearConfirm = true },
                        colors = ButtonDefaults.textButtonColors(contentColor = AakColors.CrimsonError)
                    ) {
                        Icon(AakIcons.DeleteSweep, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("Clear", fontSize = 12.sp)
                    }
                }
            }

            // Explicit warning about local-only persistence
            Surface(
                shape = RoundedCornerShape(12.dp),
                color = AakColors.AmberSurface,
                border = BorderStroke(1.dp, AakColors.AmberWarning.copy(alpha = 0.35f))
            ) {
                Row(
                    modifier = Modifier.padding(12.dp),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    verticalAlignment = Alignment.Top
                ) {
                    Icon(
                        imageVector = AakIcons.WarningAmber,
                        contentDescription = null,
                        tint = AakColors.AmberWarning,
                        modifier = Modifier.size(18.dp)
                    )
                    Text(
                        text = "Local history only (cloud backup is disabled for security). Uninstalling this app or losing this phone will permanently erase this log.",
                        fontSize = 12.sp,
                        lineHeight = 17.sp,
                        color = AakColors.TextPrimary
                    )
                }
            }

            if (records.isEmpty()) {
                Surface(
                    shape = RoundedCornerShape(14.dp),
                    color = AakColors.ObsidianBg,
                    border = BorderStroke(1.dp, AakColors.BorderSubtle),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        text = "No activation codes signed on this device yet.",
                        color = AakColors.TextSecondary,
                        fontSize = 13.sp,
                        modifier = Modifier.padding(20.dp)
                    )
                }
            } else {
                LazyColumn(
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(max = 420.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    items(records, key = { it.id }) { item ->
                        HistoryItemCard(
                            item = item,
                            onCopyCode = onCopyCode,
                            onShareCode = onShareCode
                        )
                    }
                }
            }
        }
    }

    if (showClearConfirm) {
        AlertDialog(
            onDismissRequest = { showClearConfirm = false },
            containerColor = AakColors.SurfaceElevated,
            title = { Text("Clear Activation History?", color = AakColors.TextPrimary) },
            text = {
                Text(
                    "All locally saved activation records will be deleted. Previously shared AAKA codes will still work on those users' devices.",
                    color = AakColors.TextSecondary
                )
            },
            confirmButton = {
                TextButton(
                    onClick = {
                        showClearConfirm = false
                        onClearHistory()
                    },
                    colors = ButtonDefaults.textButtonColors(contentColor = AakColors.CrimsonError)
                ) {
                    Text("Clear All")
                }
            },
            dismissButton = {
                TextButton(onClick = { showClearConfirm = false }) {
                    Text("Cancel", color = AakColors.TextSecondary)
                }
            }
        )
    }
}

@Composable
private fun HistoryItemCard(
    item: ActivationRecord,
    onCopyCode: (String) -> Unit,
    onShareCode: (String) -> Unit
) {
    val dateLabel = remember(item.createdAtMs) {
        SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.US).format(Date(item.createdAtMs))
    }

    Surface(
        shape = RoundedCornerShape(14.dp),
        color = AakColors.ObsidianBg,
        border = BorderStroke(1.dp, AakColors.BorderSubtle),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = item.note.ifBlank { "Device ${item.fingerprintShort}" },
                    fontWeight = FontWeight.SemiBold,
                    fontSize = 14.sp,
                    color = AakColors.TextPrimary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f)
                )
                Spacer(Modifier.width(8.dp))
                Text(
                    text = dateLabel,
                    fontSize = 11.sp,
                    color = AakColors.TextMuted
                )
            }

            Text(
                text = "FP: ${item.fingerprintShort}  •  Request: ${item.requestCode.take(19)}…",
                fontFamily = FontFamily.Monospace,
                fontSize = 11.sp,
                color = AakColors.TextSecondary,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )

            Text(
                text = item.activationCode,
                fontFamily = FontFamily.Monospace,
                fontSize = 11.sp,
                color = AakColors.GoldAccent,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis
            )

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                OutlinedButton(
                    onClick = { onCopyCode(item.activationCode) },
                    modifier = Modifier
                        .weight(1f)
                        .height(38.dp),
                    border = BorderStroke(1.dp, AakColors.BorderSubtle),
                    colors = ButtonDefaults.outlinedButtonColors(contentColor = AakColors.TextPrimary)
                ) {
                    Icon(AakIcons.ContentCopy, contentDescription = null, modifier = Modifier.size(15.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Copy", fontSize = 12.sp)
                }
                OutlinedButton(
                    onClick = { onShareCode(item.activationCode) },
                    modifier = Modifier
                        .weight(1f)
                        .height(38.dp),
                    border = BorderStroke(1.dp, AakColors.BorderGold),
                    colors = ButtonDefaults.outlinedButtonColors(contentColor = AakColors.GoldAccent)
                ) {
                    Icon(AakIcons.Share, contentDescription = null, modifier = Modifier.size(15.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Share", fontSize = 12.sp)
                }
            }
        }
    }
}
