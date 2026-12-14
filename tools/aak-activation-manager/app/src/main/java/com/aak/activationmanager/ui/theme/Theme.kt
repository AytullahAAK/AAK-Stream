package com.aak.activationmanager.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

object AakColors {
    val ObsidianBg = Color(0xFF090C11)
    val SurfaceCard = Color(0xFF121822)
    val SurfaceElevated = Color(0xFF192230)
    val SurfacePressed = Color(0xFF202B3D)
    val BorderSubtle = Color(0xFF273345)
    val BorderGold = Color(0x66E2B96F)

    val GoldAccent = Color(0xFFE2B96F)
    val GoldPressed = Color(0xFFCFA253)
    val GoldSurface = Color(0x1EE2B96F)

    val EmeraldSuccess = Color(0xFF34D399)
    val EmeraldSurface = Color(0x1A34D399)

    val AmberWarning = Color(0xFFFBBF24)
    val AmberSurface = Color(0x1AFBBF24)

    val CrimsonError = Color(0xFFF87171)
    val CrimsonSurface = Color(0x1AF87171)

    val TextPrimary = Color(0xFFF8FAFC)
    val TextSecondary = Color(0xFF94A3B8)
    val TextMuted = Color(0xFF64748B)
}

private val AakDarkScheme = darkColorScheme(
    primary = AakColors.GoldAccent,
    onPrimary = Color(0xFF171104),
    secondary = AakColors.SurfaceElevated,
    onSecondary = AakColors.TextPrimary,
    background = AakColors.ObsidianBg,
    onBackground = AakColors.TextPrimary,
    surface = AakColors.SurfaceCard,
    onSurface = AakColors.TextPrimary,
    surfaceVariant = AakColors.SurfaceElevated,
    onSurfaceVariant = AakColors.TextSecondary,
    outline = AakColors.BorderSubtle,
    error = AakColors.CrimsonError,
    onError = Color(0xFF2B0707)
)

private val AakTypography = Typography(
    titleLarge = TextStyle(
        fontWeight = FontWeight.Bold,
        fontSize = 20.sp,
        letterSpacing = (-0.3).sp,
        color = AakColors.TextPrimary
    ),
    titleMedium = TextStyle(
        fontWeight = FontWeight.SemiBold,
        fontSize = 16.sp,
        color = AakColors.TextPrimary
    ),
    bodyMedium = TextStyle(
        fontWeight = FontWeight.Normal,
        fontSize = 14.sp,
        lineHeight = 20.sp,
        color = AakColors.TextSecondary
    ),
    labelMedium = TextStyle(
        fontWeight = FontWeight.SemiBold,
        fontSize = 12.sp,
        letterSpacing = 0.4.sp
    ),
    bodySmall = TextStyle(
        fontFamily = FontFamily.Monospace,
        fontSize = 12.sp,
        lineHeight = 18.sp
    )
)

@Composable
fun AakActivationTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = AakDarkScheme,
        typography = AakTypography,
        content = content
    )
}
