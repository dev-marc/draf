package run.draf.watch.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameMillis
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.toRect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.toSize
import run.draf.watch.core.ActivityType
import run.draf.watch.core.holdProgress

enum class Edge(val height: Int, val textTop: Int) { BOTTOM(66, 18), TOP(88, 42), TALL_BOTTOM(88, 24) }

/** A button that fills one side of the round screen. */
@Composable
fun BoxScope.EdgeButton(text: String, edge: Edge = Edge.BOTTOM, isPrimary: Boolean = true, onClick: () -> Unit) =
    EdgeBox(text, edge, isPrimary, Modifier.clickable(role = Role.Button, onClick = onClick))

@Composable
private fun BoxScope.EdgeBox(text: String, edge: Edge, isPrimary: Boolean, modifier: Modifier) {
    Box(
        Modifier.align(if (edge == Edge.TOP) Alignment.TopCenter else Alignment.BottomCenter)
            .fillMaxWidth().height(edge.height.u)
            .background(if (isPrimary) Colors.lime else Colors.surface)
            .then(modifier),
        Alignment.TopCenter,
    ) {
        if (!isPrimary) Spacer(Modifier.fillMaxWidth().height(2.dp).background(Colors.danger))
        Words(text.uppercase(), 18, Modifier.padding(top = edge.textTop.u).widthIn(max = 150.u), if (isPrimary) Colors.bg else Colors.ink, isBold = true)
    }
}

/**
 * Stop, which must be held. Letting go, sliding off and a screen that goes off all undo it. `onProgress` gets 0 when nothing is held.
 * A screen reader cannot hold: it calls `onAsk`.
 */
@Composable
fun BoxScope.HoldButton(text: String, onProgress: (Float) -> Unit, onTooShort: () -> Unit, onHeld: () -> Unit, onAsk: () -> Unit) {
    var isPressed by remember { mutableStateOf(false) }
    val progress by rememberUpdatedState(onProgress)
    val tooShort by rememberUpdatedState(onTooShort)
    val held by rememberUpdatedState(onHeld)
    val haptics = LocalHapticFeedback.current

    LaunchedEffect(isPressed) {
        if (!isPressed) {
            progress(0f)
            return@LaunchedEffect
        }
        haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
        val pressedAt = withFrameMillis { it }
        var done = 0f
        while (done < 1f) {
            done = holdProgress(pressedAt, withFrameMillis { it })
            progress(done)
        }
        haptics.performHapticFeedback(HapticFeedbackType.LongPress)
        isPressed = false
        held()
    }
    EdgeBox(
        text, Edge.TALL_BOTTOM, isPrimary = false,
        Modifier
            .semantics(mergeDescendants = true) {
                role = Role.Button
                onClick { onAsk(); true }
            }
            .pointerInput(Unit) {
                awaitEachGesture {
                    awaitFirstDown().consume()
                    isPressed = true
                    val area = size.toSize().toRect()
                    while (isPressed) {
                        val change = awaitPointerEvent().changes.first()
                        // Otherwise a small movement could swipe the app away.
                        change.consume()
                        if (!change.pressed || change.position !in area) {
                            if (isPressed) tooShort()
                            isPressed = false
                        }
                    }
                }
            },
    )
}

/** Along the edge, so that it stays visible next to the finger. */
@Composable
fun HoldRing(progress: Float) = Canvas(Modifier.fillMaxSize()) {
    val width = size.minDimension * 12 / 270
    val inset = width / 2 + size.minDimension * 2 / 270
    val area = Rect(Offset(inset, inset), Offset(size.width - inset, size.height - inset))
    drawArc(Colors.line, 0f, 360f, false, area.topLeft, area.size, style = Stroke(width))
    drawArc(Colors.danger, -90f, 360f * progress, false, area.topLeft, area.size, style = Stroke(width))
}

@Composable
fun Chip(text: String, isPlain: Boolean = false) {
    val frame = if (isPlain) Modifier.border(1.dp, Colors.lineStrong) else Modifier.background(Colors.limeSoft)
    Words(text, 12, frame.padding(horizontal = 8.u, vertical = 2.u).widthIn(max = 160.u), if (isPlain) Colors.ink else Colors.lime, isBold = true)
}

/** A figure with its name. A screen reader reads both at once. */
@Composable
fun Figure(label: String, value: String, size: Int, maxWidth: Int, color: Color = Colors.ink, labelWidth: Int = maxWidth) {
    Column(Modifier.semantics(mergeDescendants = true) { contentDescription = "$label $value" }, horizontalAlignment = Alignment.CenterHorizontally) {
        Label(label, Modifier.widthIn(max = labelWidth.u))
        Display(value, size, Modifier.widthIn(max = maxWidth.u), color)
    }
}

/** The same icons as in the phone app: src/app/src/core/activityIcons.ts. */
private val ICONS = mapOf(
    ActivityType.ROAD to "M13.2 4.2a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0-3.6 0M13.5 8.5L10.5 14l3.5 3l-1 4.5M10.5 14l-2 3.5H4M13.5 8.5l2.5 3l3.5-.5M13.5 8.5L9 8l-2.5 3.5",
    ActivityType.TRAIL to "M11.9 3.2a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0-3.2 0M12.3 6.9L9.8 11.3l2.9 2.4l-.8 3.3M9.8 11.3l-1.7 2.7H4.7M12.3 6.9l2.1 2.4l2.9-.5M12.3 6.9L8.6 6.5L6.6 9.3M1.5 21.5l4-2.5l3.5 2.5l5-1l4.5-5l4 6",
    ActivityType.BOOTCAMP to "M17.4 7.6a1.9 1.9 0 1 0 3.8 0a1.9 1.9 0 1 0-3.8 0M15.5 10.8L9.5 13.8L3 17.8M15.5 10.8L14 14.6l1.8 3.7M1.5 21.2h21",
    ActivityType.WALKING to "M10.7 3.8a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0-3.6 0M12 8.2L11.5 14l3 3.3l1 4.2M11.5 14l-1 3.8L8 21.5M12 8.2l2.3 3.3l2.7 1M12 8.2L9 10l-.8 3.3",
    ActivityType.CYCLING to "M1.7 16a4 4 0 1 0 8 0a4 4 0 1 0-8 0M14.3 16a4 4 0 1 0 8 0a4 4 0 1 0-8 0M5.7 16L9 9.5h6.7L11.5 16H5.7M11.5 16L8.3 7M6.5 7h3.5M18.3 16L15 6h3",
    ActivityType.MOUNTAINBIKING to "M1.7 14.7a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0-7 0M13.6 9.8a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0-7 0M5.2 14.7L6.5 8.7l5.5-2.2L10.4 12.6L5.2 14.7M10.4 12.6L5.5 6.7M4 7.3l3-1.2M17.1 9.8L11.3 3.3l2.7-1.1M2 22l6.5-2.5l3 .8l4-3.3l3 .3l4-3.3",
    ActivityType.OTHER to "M10.2 3.8a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0-3.6 0M12 8.2V15M12 8.2L8 13M12 8.2L16 13M12 15L9 21.5M12 15L15 21.5",
)

@Composable
fun TypeIcon(type: ActivityType, color: Color, size: Int) {
    val path = remember(type) { PathParser().parsePathString(ICONS.getValue(type)).toPath() }
    Canvas(Modifier.size(size.u)) {
        scale(this.size.width / 24, Offset.Zero) { drawPath(path, color, style = Stroke(2f)) }
    }
}

@Composable
fun TypeRow(type: ActivityType, name: String, iconSize: Int, modifier: Modifier, color: Color = Colors.ink, iconColor: Color = Colors.lime, textWidth: Int = 130, end: @Composable () -> Unit = {}) {
    Row(modifier, verticalAlignment = Alignment.CenterVertically) {
        TypeIcon(type, iconColor, iconSize)
        Spacer(Modifier.size(9.u))
        Words(name, 16, Modifier.widthIn(max = textWidth.u), color, isBold = true)
        end()
    }
}
