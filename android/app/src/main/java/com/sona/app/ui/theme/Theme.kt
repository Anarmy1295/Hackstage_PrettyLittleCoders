// [Owner: Ana]
package com.sona.app.ui.theme

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.sona.app.R

/** Brand and tech labels. Has no ă/ș/ț glyphs: never use it for Romanian text. */
val Orbitron = FontFamily(
    Font(R.font.orbitron_bold, FontWeight.Bold),
    Font(R.font.orbitron_black, FontWeight.Black),
)

/** Screen titles, concert names, big dates. */
val BebasNeue = FontFamily(Font(R.font.bebas_neue_regular, FontWeight.Normal))

/** Everything people read. */
val Montserrat = FontFamily(
    Font(R.font.montserrat_regular, FontWeight.Normal),
    Font(R.font.montserrat_medium, FontWeight.Medium),
    Font(R.font.montserrat_semibold, FontWeight.SemiBold),
)

object SonaType {
    val Brand = TextStyle(fontFamily = Orbitron, fontWeight = FontWeight.Black, fontSize = 20.sp, letterSpacing = 0.14.em)
    val Tech = TextStyle(fontFamily = Orbitron, fontWeight = FontWeight.Bold, fontSize = 13.sp, letterSpacing = 0.14.em)
}

private val typography = Typography(
    headlineLarge = TextStyle(fontFamily = BebasNeue, fontSize = 40.sp, lineHeight = 42.sp),
    headlineMedium = TextStyle(fontFamily = BebasNeue, fontSize = 32.sp, lineHeight = 34.sp),
    headlineSmall = TextStyle(fontFamily = BebasNeue, fontSize = 28.sp, lineHeight = 30.sp),
    titleMedium = TextStyle(fontFamily = Montserrat, fontWeight = FontWeight.SemiBold, fontSize = 16.sp),
    bodyLarge = TextStyle(fontFamily = Montserrat, fontSize = 16.sp, lineHeight = 24.sp),
    bodyMedium = TextStyle(fontFamily = Montserrat, fontSize = 15.sp, lineHeight = 22.sp),
    bodySmall = TextStyle(fontFamily = Montserrat, fontSize = 13.sp, lineHeight = 18.sp),
    labelLarge = TextStyle(fontFamily = Montserrat, fontWeight = FontWeight.SemiBold, fontSize = 15.sp),
    labelMedium = TextStyle(fontFamily = Montserrat, fontWeight = FontWeight.Medium, fontSize = 13.sp),
    labelSmall = TextStyle(fontFamily = Montserrat, fontWeight = FontWeight.Medium, fontSize = 13.sp),
)

private val colors = darkColorScheme(
    primary = SonaColors.Cyan,
    onPrimary = SonaColors.Bg,
    primaryContainer = SonaColors.Cyan,
    onPrimaryContainer = SonaColors.Bg,
    secondary = SonaColors.Mint,
    onSecondary = SonaColors.Bg,
    secondaryContainer = SonaColors.Cyan, // selected chips and menu item
    onSecondaryContainer = SonaColors.Bg,
    tertiary = SonaColors.Pink,
    onTertiary = SonaColors.Bg,
    background = SonaColors.Bg,
    onBackground = SonaColors.White,
    surface = SonaColors.Bg,
    onSurface = SonaColors.White,
    surfaceVariant = SonaColors.Surface,
    onSurfaceVariant = SonaColors.Text2,
    surfaceContainer = SonaColors.Surface,
    surfaceContainerLow = SonaColors.SurfaceDeep,
    surfaceContainerHigh = SonaColors.Surface,
    surfaceContainerHighest = SonaColors.Surface,
    outline = SonaColors.Mint.copy(alpha = 0.5f),
    outlineVariant = SonaColors.Border,
    error = SonaColors.Error,
    onError = SonaColors.Bg,
)

private val shapes = Shapes(
    medium = RoundedCornerShape(20.dp),
    large = RoundedCornerShape(20.dp),
)

/** SONA is always dark, whatever the system theme is. */
@Composable
fun SonaTheme(content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = colors, typography = typography, shapes = shapes, content = content)
}
