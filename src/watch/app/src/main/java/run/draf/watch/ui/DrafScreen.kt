package run.draf.watch.ui

import androidx.activity.compose.BackHandler
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import kotlinx.coroutines.delay
import run.draf.watch.R
import run.draf.watch.core.ActivityType
import run.draf.watch.core.Controller
import run.draf.watch.core.ControllerView
import run.draf.watch.core.GpsStatus
import run.draf.watch.core.RecorderState
import run.draf.watch.core.elapsedMs
import run.draf.watch.core.formatTime

/** The wrist is down. `update` goes up once per minute. */
data class Ambient(val update: Int, val needsShift: Boolean)

private const val SAVED_MS = 10_000L

@Composable
fun DrafScreen(
    controller: Controller,
    hasLocation: Boolean,
    ambient: Ambient?,
    firstType: () -> ActivityType,
    onType: (ActivityType) -> Unit,
    onAskLocation: () -> Unit,
    onStart: (ActivityType) -> Unit,
    /** The start screen is visible, so GPS can search. */
    onReady: () -> Unit,
    clock: () -> Long = System::currentTimeMillis,
) {
    val view by controller.view.collectAsState()
    var type by rememberSaveable { mutableStateOf(firstType()) }
    var isPicking by rememberSaveable { mutableStateOf(false) }
    var isAsking by rememberSaveable { mutableStateOf(false) }
    val saved = view.saved
    val state = view.state

    fun close() {
        controller.dismissSaved()
        onReady()
    }

    when {
        ambient != null -> DimmedOrBlack(view, ambient, clock)
        state is RecorderState.Active && !state.isPaused -> {
            val now by ticking(clock)
            RecordingScreen(state.run.type, state.distanceM, elapsedMs(state, now), state.pace.sPerKm.takeIf { view.isLive(now) }, view.gps(now), view.saveFailed, controller::pause)
        }
        state is RecorderState.Active && isAsking -> {
            BackHandler { isAsking = false }
            StopScreen(onCancel = { isAsking = false }) {
                isAsking = false
                controller.stop()
            }
        }
        state is RecorderState.Active -> {
            val error = when {
                view.saveFailed -> stringResource(R.string.save_failed_short)
                view.startFailed -> stringResource(R.string.start_failed_short)
                else -> null
            }
            PausedScreen(
                state.distanceM, elapsedMs(state, 0), state.interruptedAt?.let { formatTime(it, state.run.utcOffsetMin) }, error,
                // The permission can be taken away while Draf is closed.
                onResume = { if (hasLocation) controller.resume() else onAskLocation() }, onStop = controller::stop, onAskStop = { isAsking = true },
            )
        }
        saved != null -> {
            LaunchedEffect(saved) {
                delay(SAVED_MS)
                close()
            }
            BackHandler { close() }
            SavedScreen(saved, ::close)
        }
        !hasLocation -> LocationScreen(onAskLocation)
        isPicking -> {
            BackHandler { isPicking = false }
            TypeScreen(type) {
                type = it
                onType(it)
                isPicking = false
            }
        }
        else -> {
            val now by ticking(clock)
            val error = when {
                view.saveFailed -> stringResource(R.string.save_failed_short)
                view.startFailed -> stringResource(R.string.start_failed)
                else -> null
            }
            ReadyScreen(type, view.gps(now), error, onPick = { isPicking = true }, onStart = { onStart(type) })
        }
    }
}

/** Weak positions do not count, so the pace would stand still. The phone shows a dash too. */
private fun ControllerView.isLive(now: Long): Boolean = gps(now) == GpsStatus.OK

@Composable
private fun DimmedOrBlack(view: ControllerView, ambient: Ambient, clock: () -> Long) {
    // Only what is known at the minute: drawing for every position would cost battery.
    val state = remember(ambient.update) { view.state }
    val now = remember(ambient.update) { clock() }
    if (state is RecorderState.Active) {
        DimmedScreen(state.distanceM, elapsedMs(state, now), state.isPaused, if (ambient.needsShift) ambient.update % 3 * 3 - 3 else 0)
    } else {
        Round(Color.Black) {}
    }
}

/** The time, once per second. */
@Composable
private fun ticking(clock: () -> Long) = remember { mutableLongStateOf(clock()) }.also { now ->
    LaunchedEffect(Unit) {
        while (true) {
            now.longValue = clock()
            delay(1000 - clock() % 1000)
        }
    }
}
