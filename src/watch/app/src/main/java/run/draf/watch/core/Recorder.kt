package run.draf.watch.core

import kotlin.math.abs
import kotlin.math.max

// The same state machine as in src/app/src/core/recorder.ts. The file watch-rules.txt proves that both give the same results.

/** Number of fixes in a row at which a jump is believed. */
private const val LASTING_JUMP_FIXES = 5

sealed interface RecorderState {
    data object Idle : RecorderState

    data class Active(
        val isPaused: Boolean,
        val run: NewRun,
        val segments: List<Segment>,
        val distanceM: Double = 0.0,
        /** Last point counted for distance; null at the start of a segment. */
        val anchor: Fix? = null,
        val lastFix: Fix? = null,
        /** Number of points that are accurate enough. */
        val pointCount: Int = 0,
        /** Set when an open recording was closed at launch, until the runner resumes. */
        val interruptedAt: Long? = null,
        /** Time of the fix dropped in this segment because it lay before the segment start. */
        val droppedT: Long? = null,
        /** Row of fixes that fit each other but not the anchor: may be a lasting jump. */
        val jump: Jump? = null,
        val pace: Pace = Pace.NONE,
    ) : RecorderState
}

data class Jump(val first: Fix, val last: Fix, val count: Int)

sealed interface RecorderEvent {
    data class Start(val run: NewRun) : RecorderEvent
    data class Position(val fix: Fix) : RecorderEvent
    data class Recover(val data: RunData) : RecorderEvent
    data class Pause(val at: Long) : RecorderEvent
    data class Resume(val at: Long) : RecorderEvent
    data object Stop : RecorderEvent
}

private fun isValid(fix: Fix): Boolean =
    fix.lat.isFinite() && fix.lon.isFinite() && abs(fix.lat) <= 90 && abs(fix.lon) <= 180

private fun RecorderState.Active.add(fix: Fix): RecorderState.Active {
    if (!isUsable(fix)) return copy(lastFix = fix)
    val next = copy(lastFix = fix, pointCount = pointCount + 1)
    var from = anchor ?: fix
    if (!fits(run.type, from, fix)) {
        val row = if (jump != null && fits(run.type, jump.last, fix)) {
            jump.copy(last = fix, count = jump.count + 1)
        } else {
            Jump(fix, fix, 1)
        }
        if (row.count < LASTING_JUMP_FIXES) return next.copy(jump = row)
        // The jump itself is not counted, only the step within the row.
        from = row.first
    }
    val step = countedStepM(run.type, from, fix)
    val distance = distanceM + step
    return next.copy(
        distanceM = distance,
        anchor = if (step > 0) fix else from,
        jump = null,
        pace = (if (from === anchor) pace else Pace.NONE).follow(from, fix, step > 0, distance),
    )
}

/** The second value keeps the duration right when the clock of the watch is ahead of GPS time. */
private fun interruptedEnd(startedAt: Long, fixes: List<Fix>): Long =
    if (fixes.isEmpty()) startedAt else max(fixes.last().t, startedAt + (fixes.last().t - fixes.first().t))

private fun recover(data: RunData): RecorderState {
    if (data.status == RunStatus.FINISHED) return RecorderState.Idle
    var state = RecorderState.Active(isPaused = true, run = data.run, segments = emptyList())
    for ((segment, fixes) in data.segments) {
        state = state.copy(anchor = null, jump = null, pace = Pace.NONE)
        for (fix in fixes) state = state.add(fix)
        val endedAt = segment.endedAt ?: interruptedEnd(segment.startedAt, fixes)
        state = state.copy(
            segments = state.segments + segment.copy(endedAt = endedAt),
            interruptedAt = if (segment.endedAt == null) endedAt else state.interruptedAt,
        )
    }
    return state.copy(pace = Pace.NONE)
}

private fun RecorderState.Active.receive(fix: Fix): RecorderState {
    val segment = segments.last()
    if (!isValid(fix) || (lastFix != null && fix.t <= lastFix.t)) return this
    if (fix.t < segment.startedAt) {
        // The first one may be a cached position. A newer one is live: the clock of the watch is ahead.
        if (droppedT == null) return copy(droppedT = fix.t)
        if (fix.t <= droppedT) return this
    }
    return add(fix)
}

/** Pure state machine. The same reference back means that the event was ignored. */
fun reduce(state: RecorderState, event: RecorderEvent): RecorderState = when (state) {
    RecorderState.Idle -> when (event) {
        is RecorderEvent.Start ->
            RecorderState.Active(isPaused = false, run = event.run, segments = listOf(Segment(0, event.run.startedAt, null)))
        is RecorderEvent.Recover -> recover(event.data)
        else -> state
    }
    is RecorderState.Active -> when (event) {
        is RecorderEvent.Position -> if (state.isPaused) state else state.receive(event.fix)
        is RecorderEvent.Pause -> if (state.isPaused) state else state.copy(
            isPaused = true,
            segments = state.segments.map { if (it.endedAt == null) it.copy(endedAt = event.at) else it },
        )
        is RecorderEvent.Resume -> if (!state.isPaused) state else state.copy(
            isPaused = false,
            segments = state.segments + Segment(state.segments.size, event.at, null),
            anchor = null,
            interruptedAt = null,
            droppedT = null,
            jump = null,
            pace = Pace.NONE,
        )
        RecorderEvent.Stop -> if (state.isPaused) RecorderState.Idle else state
        else -> state
    }
}

/** A negative difference means that the clock was changed. */
fun elapsedMs(state: RecorderState.Active, now: Long): Long =
    state.segments.sumOf { max(0, (it.endedAt ?: now) - it.startedAt) }
