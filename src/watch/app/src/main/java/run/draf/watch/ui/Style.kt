package run.draf.watch.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.text.TextAutoSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.LineHeightStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextGeometricTransform
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.min
import androidx.compose.ui.unit.sp
import run.draf.watch.R
import kotlin.math.roundToInt

/** The colors of src/app/src/ui/tokens.ts. */
object Colors {
    val bg = Color(0xFF0B0B0C)
    val surface = Color(0xFF161618)
    val line = Color(0xFF2E2E2E)
    val lineStrong = Color(0xFF6B6B72)
    val ink = Color.White
    val muted = Color(0xFFB3B3B8)
    val lime = Color(0xFFC8FF00)
    val limeSoft = Color(0xFF1C2400)
    val danger = Color(0xFFFF6B5E)
}

private val anton = FontFamily(Font(R.font.anton))
private val archivo = FontFamily(Font(R.font.archivo, FontWeight.Normal), Font(R.font.archivo_extrabold, FontWeight.ExtraBold))

/** The mockups are drawn on a screen of 270 wide. Everything has the same place on every round watch. */
private const val MOCKUP = 270
private val LocalUnit = staticCompositionLocalOf { 1.dp }

/** Text that must be read as a sentence grows with the text size of the watch, as far as it fits. */
private const val MAX_TEXT_SCALE = 1.25f

val Int.u: Dp
    @Composable @ReadOnlyComposable get() = LocalUnit.current * this

@Composable
@ReadOnlyComposable
private fun size(size: Int, grows: Boolean): TextUnit {
    val scale = LocalDensity.current.fontScale
    val wanted = if (grows) scale.coerceIn(1f, MAX_TEXT_SCALE) else 1f
    // Undoes what sp does by itself. The figures already are as large as the screen allows.
    return with(LocalDensity.current) { (LocalUnit.current * size * wanted).toSp() }
}

@Composable
fun Round(background: Color = Colors.bg, content: @Composable BoxScope.() -> Unit) {
    BoxWithConstraints(Modifier.fillMaxSize().background(Color.Black), Alignment.Center) {
        CompositionLocalProvider(LocalUnit provides min(maxWidth, maxHeight) / MOCKUP) {
            Box(Modifier.fillMaxSize().clip(CircleShape).background(background), Alignment.TopCenter, content = content)
        }
    }
}

/** The font itself takes one and a half times its size. This leaves out the empty space above and below the capitals. */
private fun Modifier.tight(size: TextUnit) = layout { measurable, constraints ->
    val text = measurable.measure(constraints.copy(minHeight = 0, maxHeight = Constraints.Infinity))
    val height = (size.toPx() * 1.05f).roundToInt()
    layout(text.width, height) { text.place(0, (height - text.height) / 2) }
}

/** Large figures and titles. Gets smaller when it does not fit, for example after 100 km. */
@Composable
fun Display(text: String, size: Int, modifier: Modifier = Modifier, color: Color = Colors.ink) {
    val largest = size(size, grows = false)
    BasicText(
        text.uppercase(),
        modifier.tight(largest),
        style = TextStyle(
            color = color, fontFamily = anton, textAlign = TextAlign.Center,
            textGeometricTransform = TextGeometricTransform(skewX = -0.14f),
        ),
        maxLines = 1,
        softWrap = false,
        autoSize = TextAutoSize.StepBased(largest * 0.5f, largest, 0.5.sp),
    )
}

@Composable
fun Label(text: String, modifier: Modifier = Modifier, color: Color = Colors.muted) =
    Words(text.uppercase(), 12, modifier, color, isBold = true, spacing = 0.5.sp)

@Composable
fun Words(
    text: String, size: Int, modifier: Modifier = Modifier, color: Color = Colors.ink, isBold: Boolean = false, spacing: TextUnit = 0.sp, lines: Int = 1,
) {
    val largest = size(size, grows = true)
    BasicText(
        text,
        modifier,
        style = TextStyle(
            color = color, fontFamily = archivo, fontWeight = if (isBold) FontWeight.ExtraBold else FontWeight.Normal,
            lineHeight = largest * 1.3f, lineHeightStyle = LineHeightStyle(LineHeightStyle.Alignment.Center, LineHeightStyle.Trim.None), letterSpacing = spacing, textAlign = TextAlign.Center,
        ),
        maxLines = lines,
        autoSize = TextAutoSize.StepBased(largest * 0.6f, largest, 0.25.sp),
    )
}
