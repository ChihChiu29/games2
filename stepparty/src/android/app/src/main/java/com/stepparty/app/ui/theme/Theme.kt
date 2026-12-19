package com.stepparty.app.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

val CreamBackground = Color(0xFFFFF9F2)
val CardSurface = Color(0xFFFFFFFF)
val SoftPeachSurface = Color(0xFFFFF0E5)
val CoralPrimary = Color(0xFFFF7A59)
val CoralDark = Color(0xFFE05A38)
val MintSecondary = Color(0xFF38C19B)
val SunnyGold = Color(0xFFFFB830)
val LavenderAccent = Color(0xFF8B7CF6)
val EspressoText = Color(0xFF3D2C2E)
val MutedBrown = Color(0xFF7D6B6D)
val TrackBg = Color(0xFFF3EAE2)

private val StepPartyColors = lightColorScheme(
    primary = CoralPrimary,
    onPrimary = Color.White,
    primaryContainer = SoftPeachSurface,
    onPrimaryContainer = EspressoText,
    secondary = MintSecondary,
    onSecondary = Color.White,
    tertiary = LavenderAccent,
    background = CreamBackground,
    onBackground = EspressoText,
    surface = CardSurface,
    onSurface = EspressoText,
    surfaceVariant = Color(0xFFF7EFE7),
    onSurfaceVariant = MutedBrown,
)

@Composable
fun StepPartyTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = StepPartyColors,
        content = content,
    )
}
