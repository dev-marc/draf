package run.draf.watch.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.selection.selectable
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.wear.compose.foundation.lazy.ScalingLazyColumn
import androidx.wear.compose.foundation.lazy.items
import androidx.wear.compose.foundation.lazy.rememberScalingLazyListState
import kotlinx.coroutines.delay
import run.draf.watch.R
import run.draf.watch.core.ActivityType
import run.draf.watch.core.GpsStatus
import run.draf.watch.core.Saved
import run.draf.watch.core.averageSPerKm
import run.draf.watch.core.formatDuration
import run.draf.watch.core.formatKm
import run.draf.watch.core.formatRate
import run.draf.watch.core.formatShortKm
import java.util.Locale

/** The screens of .docs/intents/intent-048-wear-os/designs/watch.html, without any state of the app. */

private const val HINT_MS = 3000L

@Composable
private fun locale(): Locale = Locale.forLanguageTag(LocalResources.current.getString(R.string.language))

@Composable
fun typeName(type: ActivityType): String = stringResource(
    when (type) {
        ActivityType.ROAD -> R.string.type_road
        ActivityType.TRAIL -> R.string.type_trail
        ActivityType.BOOTCAMP -> R.string.type_bootcamp
        ActivityType.WALKING -> R.string.type_walking
        ActivityType.CYCLING -> R.string.type_cycling
        ActivityType.MOUNTAINBIKING -> R.string.type_mountainbiking
        ActivityType.OTHER -> R.string.type_other
    },
)

@Composable
private fun gpsText(gps: GpsStatus): String = stringResource(
    when (gps) {
        GpsStatus.SEARCHING -> R.string.gps_searching
        GpsStatus.WEAK -> R.string.gps_weak
        GpsStatus.OK -> R.string.gps_ok
    },
)

@Composable
private fun Space(height: Int) = Spacer(Modifier.height(height.u))

@Composable
private fun Stack(top: Int, content: @Composable () -> Unit) = Column(Modifier.padding(top = top.u), horizontalAlignment = Alignment.CenterHorizontally) { content() }

@Composable
fun ReadyScreen(type: ActivityType, gps: GpsStatus, error: String?, onPick: () -> Unit, onStart: () -> Unit) = Round {
    Stack(28) {
        Display("Draf", 28, color = Colors.lime)
        Space(if (error == null) 12 else 4)
        if (error == null) Chip(gpsText(gps)) else Words(error, 13, Modifier.width(200.u), Colors.danger, lines = 2)
        Space(if (error == null) 18 else 10)
        val title = stringResource(R.string.type_title)
        TypeRow(
            type, typeName(type), 22,
            Modifier.height(52.u).background(Colors.surface).border(2.dp, Colors.lineStrong)
                .clickable(role = Role.DropdownList, onClick = onPick)
                .semantics(mergeDescendants = true) { contentDescription = title }
                .padding(horizontal = 14.u),
        ) {
            Spacer(Modifier.width(10.u))
            Canvas(Modifier.size(10.u, 6.u)) {
                drawLine(Colors.muted, Offset.Zero, Offset(size.width / 2, size.height), 2.dp.toPx())
                drawLine(Colors.muted, Offset(size.width / 2, size.height), Offset(size.width, 0f), 2.dp.toPx())
            }
        }
    }
    EdgeButton(stringResource(R.string.start), onClick = onStart)
}

/** Also scrolls with the crown or the edge of the watch. */
@Composable
fun TypeScreen(chosen: ActivityType, onChoose: (ActivityType) -> Unit) = Round {
    ScalingLazyColumn(
        Modifier.fillMaxSize(),
        state = rememberScalingLazyListState(initialCenterItemIndex = chosen.ordinal),
        verticalArrangement = Arrangement.spacedBy(6.u),
    ) {
        items(ActivityType.entries) { type ->
            val isChosen = type == chosen
            TypeRow(
                type, typeName(type), 24,
                Modifier.width(196.u).height(58.u)
                    .background(if (isChosen) Colors.lime else Colors.surface)
                    .selectable(isChosen, role = Role.RadioButton) { onChoose(type) }
                    .padding(horizontal = 12.u),
                color = if (isChosen) Colors.bg else Colors.ink,
                iconColor = if (isChosen) Colors.bg else Colors.lime,
            )
        }
    }
}

@Composable
fun LocationScreen(onAllow: () -> Unit) = Round {
    Stack(38) {
        Display(stringResource(R.string.location), 28, color = Colors.lime)
        Space(8)
        Words(stringResource(R.string.location_why), 14, Modifier.width(206.u), lines = 5)
    }
    EdgeButton(stringResource(R.string.allow), onClick = onAllow)
}

@Composable
fun RecordingScreen(type: ActivityType, distanceM: Double, elapsedMs: Long, sPerKm: Double?, gps: GpsStatus, saveFailed: Boolean, onPause: () -> Unit) = Round {
    val km = formatKm(distanceM, locale())
    if (saveFailed) {
        Stack(30) {
            Display(stringResource(R.string.value_km, km), 46, Modifier.widthIn(max = 160.u), Colors.lime)
            Space(8)
            Words(stringResource(R.string.save_failed), 14, Modifier.width(210.u), Colors.danger, lines = 4)
        }
    } else {
        Stack(22) {
            // Without GPS the figures stand still, so the runner has to know why.
            Figure(
                if (gps == GpsStatus.OK) stringResource(R.string.km) else gpsText(gps), // The label is close to the edge of the round screen.
                km, 66, 200, Colors.lime, labelWidth = 138,
            )
            Space(12)
            Row(Modifier.width(240.u), Arrangement.spacedBy(16.u, Alignment.CenterHorizontally)) {
                Figure(stringResource(R.string.time), formatDuration(elapsedMs), 36, 112)
                Figure(stringResource(if (type.usesSpeed) R.string.speed else R.string.pace), formatRate(type, sPerKm, locale()), 36, 88)
            }
        }
    }
    EdgeButton(stringResource(R.string.pause), onClick = onPause)
}

/** With the wrist down: almost black, and without seconds. Android draws it again once per minute. */
@Composable
fun DimmedScreen(distanceM: Double, elapsedMs: Long, isPaused: Boolean, shift: Int) = Round(Color.Black) {
    Box(Modifier.fillMaxSize().offset(shift.dp, shift.dp), Alignment.TopCenter) {
        Stack(58) {
            Display(formatShortKm(distanceM, locale()), 72, Modifier.widthIn(max = 210.u), Colors.muted)
            Space(6)
            Label(stringResource(R.string.km))
            Space(8)
            Display(stringResource(R.string.value_min, elapsedMs / 60_000), 32, Modifier.widthIn(max = 180.u), Colors.muted)
            if (isPaused) Label(stringResource(R.string.paused))
        }
    }
}

@Composable
fun PausedScreen(
    distanceM: Double, elapsedMs: Long, interruptedAt: String?, error: String?, onResume: () -> Unit, onStop: () -> Unit, onAskStop: () -> Unit,
) {
    var held by remember { mutableFloatStateOf(0f) }
    var hints by remember { mutableStateOf(0) }
    LaunchedEffect(hints) {
        if (hints == 0) return@LaunchedEffect
        delay(HINT_MS)
        hints = 0
    }
    Round {
        EdgeButton(stringResource(R.string.resume), Edge.TOP, onClick = onResume)
        Stack(94) {
            Display(stringResource(R.string.value_km, formatKm(distanceM, locale())), 46, Modifier.widthIn(max = 220.u), Colors.lime)
            Space(3)
            val width = Modifier.widthIn(max = 236.u)
            when {
                hints > 0 -> Words(stringResource(R.string.stop_hint), 14, width)
                error != null -> Words(error, 14, width, Colors.danger)
                interruptedAt != null -> Words(stringResource(R.string.interrupted, interruptedAt), 14, width)
                else -> Label("${formatDuration(elapsedMs)} · ${stringResource(R.string.paused)}", width)
            }
        }
        HoldButton(stringResource(R.string.stop), onProgress = { held = it }, onTooShort = { hints++ }, onHeld = onStop, onAsk = onAskStop)
        // Above the button, which keeps getting the finger.
        if (held > 0f) HoldScreen(held)
    }
}

@Composable
fun HoldScreen(progress: Float) = Round {
    HoldRing(progress)
    Stack(84) {
        Display(stringResource(R.string.stop), 52)
        Space(8)
        Words(stringResource(R.string.keep_holding), 15, Modifier.widthIn(max = 190.u), Colors.muted)
    }
}

/** Instead of holding, for a screen reader. */
@Composable
fun StopScreen(onCancel: () -> Unit, onStop: () -> Unit) = Round {
    EdgeButton(stringResource(R.string.cancel), Edge.TOP, onClick = onCancel)
    Stack(120) { Words(stringResource(R.string.stop_question), 17, Modifier.widthIn(max = 230.u), isBold = true) }
    EdgeButton(stringResource(R.string.stop_confirm), Edge.TALL_BOTTOM, isPrimary = false, onClick = onStop)
}

@Composable
fun SavedScreen(saved: Saved, onClose: () -> Unit) = Round {
    val rate = formatRate(saved.type, averageSPerKm(saved.totals), locale())
    Box(Modifier.fillMaxSize().clickable(role = Role.Button, onClick = onClose), Alignment.TopCenter) {
        Stack(46) {
            Display(stringResource(R.string.saved), 26)
            Space(10)
            Display(stringResource(R.string.value_km, formatKm(saved.totals.distanceM, locale())), 54, Modifier.widthIn(max = 220.u), Colors.lime)
            Space(6)
            val average = stringResource(if (saved.type.usesSpeed) R.string.average_speed else R.string.average_pace, rate)
            Label("${formatDuration(saved.totals.elapsedMs)} · $average", Modifier.widthIn(max = 220.u))
            Space(16)
            Chip(stringResource(R.string.on_watch), isPlain = true)
        }
    }
}
