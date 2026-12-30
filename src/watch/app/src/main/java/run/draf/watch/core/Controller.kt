package run.draf.watch.core

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow

/** Synchronous; every method throws on failure. */
interface RunStore {
    /** Also opens segment 0. */
    fun createRun(run: NewRun)

    /** The same t again is ignored. */
    fun appendFix(runId: String, segment: Int, fix: Fix)
    fun pause(runId: String, at: Long)
    fun resume(runId: String, segment: Int, at: Long)
    fun finish(runId: String, at: Long, totals: Totals)
    fun loadUnfinished(): RunData?
}

/** GPS, and what keeps the app running. `start`, `resume` and `search` throw on failure. The others can always be called. */
interface LocationSource {
    /** Only while the app is visible, before the start. */
    fun search()
    fun start(elapsedMs: Long)
    fun pause()
    fun resume(elapsedMs: Long)
    fun stop()
}

enum class GpsStatus { SEARCHING, WEAK, OK }

private const val SEARCHING_AFTER_MS = 10_000L

data class ControllerView(
    val state: RecorderState = RecorderState.Idle,
    val saveFailed: Boolean = false,
    val startFailed: Boolean = false,
    val gpsError: Boolean = false,
    /** Watch time at which the last accepted fix came in; null after start and resume. */
    val lastFixAt: Long? = null,
    /** The last fix while searching before the start. Never stored, and not part of the run. */
    val found: Fix? = null,
    /** The activity that was just stored, until the runner has seen it. */
    val saved: Saved? = null,
) {
    fun gps(now: Long): GpsStatus {
        val fix = if (state is RecorderState.Active) state.lastFix else found
        return when {
            gpsError || fix == null || lastFixAt == null || now - lastFixAt > SEARCHING_AFTER_MS -> GpsStatus.SEARCHING
            isUsable(fix) -> GpsStatus.OK
            else -> GpsStatus.WEAK
        }
    }
}

data class Saved(val type: ActivityType, val totals: Totals)

/**
 * Connects the rules, the storage and GPS. Everything runs on the main thread, one step after the other. The store is always
 * written before the screen changes.
 */
class Controller(
    private val store: RunStore,
    private val source: LocationSource,
    private val now: () -> Long,
    private val newRun: (ActivityType) -> NewRun,
) {
    private val current = MutableStateFlow(ControllerView())
    val view: StateFlow<ControllerView> = current

    /** Fixes whose insert failed, oldest first. */
    private val unsaved = ArrayDeque<Triple<String, Int, Fix>>()
    private var isSearching = false
    private var recoverFailed = false

    private fun update(change: ControllerView.() -> ControllerView) {
        current.value = current.value.change()
    }

    private val active get() = current.value.state as? RecorderState.Active

    /** Storage can fail at any time, for example when it is full. Reports it instead of throwing. */
    private fun save(write: () -> Unit): Boolean = try {
        write()
        true
    } catch (_: Exception) {
        update { copy(saveFailed = true) }
        false
    }

    private fun saveFixes() {
        while (unsaved.isNotEmpty()) {
            val (runId, segment, fix) = unsaved.first()
            store.appendFix(runId, segment, fix)
            unsaved.removeFirst()
        }
    }

    /** Restores an unfinished run after the app was killed. Does nothing during a run. */
    fun recover() {
        if (active != null) return
        val data = try {
            store.loadUnfinished()
        } catch (_: Exception) {
            recoverFailed = true
            update { copy(saveFailed = true) }
            return
        }
        recoverFailed = false
        if (data == null) return
        val state = reduce(RecorderState.Idle, RecorderEvent.Recover(data)) as? RecorderState.Active ?: return
        val saved = data.status != RunStatus.RECORDING || save { store.pause(state.run.id, state.segments.last().endedAt!!) }
        stopSearch()
        update { copy(state = state, saveFailed = !saved, saved = null) }
    }

    /** Turns GPS on before the start. Starting works without a position too. */
    fun search() {
        if (active != null || isSearching) return
        isSearching = true
        update { copy(found = null, lastFixAt = null, gpsError = false) }
        try {
            source.search()
        } catch (_: Exception) {
            isSearching = false
            update { copy(gpsError = true) }
        }
    }

    fun stopSearch() {
        if (!isSearching) return
        isSearching = false
        source.stop()
        update { copy(found = null, lastFixAt = null, gpsError = false) }
    }

    fun start(type: ActivityType) {
        if (recoverFailed) recover()
        if (active != null || recoverFailed) return
        update { copy(startFailed = false, saveFailed = false) }
        try {
            source.start(0)
        } catch (_: Exception) {
            return failStart { copy(startFailed = true) }
        }
        val run = newRun(type)
        if (!save { store.createRun(run) }) return failStart { this }
        isSearching = false
        update { ControllerView(state = reduce(state, RecorderEvent.Start(run))) }
    }

    private fun failStart(change: ControllerView.() -> ControllerView) {
        source.stop()
        update(change)
        if (isSearching) {
            isSearching = false
            search()
        }
    }

    fun pause() {
        val at = now()
        val before = active ?: return
        val state = reduce(before, RecorderEvent.Pause(at))
        if (state === before || !save { store.pause(before.run.id, at) }) return
        // Fixes that still cannot be saved stay in memory; stopping waits for them.
        val saved = save(::saveFixes)
        update { copy(state = state, saveFailed = !saved, gpsError = false) }
        source.pause()
    }

    fun resume() {
        val before = active?.takeIf { it.isPaused } ?: return
        val at = now()
        update { copy(startFailed = false) }
        try {
            source.resume(elapsedMs(before, at))
        } catch (_: Exception) {
            source.pause()
            return update { copy(startFailed = true, saveFailed = unsaved.isNotEmpty()) }
        }
        val state = reduce(before, RecorderEvent.Resume(at)) as RecorderState.Active
        val saved = save {
            saveFixes()
            store.resume(state.run.id, state.segments.size - 1, at)
        }
        if (!saved) return source.pause()
        update { copy(state = state, saveFailed = false, gpsError = false, lastFixAt = null) }
    }

    /** Refused while something cannot be saved: the run then stays paused, and the runner can try again. */
    fun stop() {
        val state = active?.takeIf { it.isPaused } ?: return
        val at = now()
        val totals = Totals(elapsedMs(state, at), state.distanceM, state.pointCount)
        val saved = save {
            saveFixes()
            store.finish(state.run.id, at, totals)
        }
        if (!saved) return
        update { ControllerView(saved = Saved(state.run.type, totals)) }
        source.stop()
    }

    fun dismissSaved() = update { copy(saved = null) }

    fun onFix(fix: Fix) {
        val before = active
        if (before == null) {
            if (isSearching) update { copy(found = fix, gpsError = false, lastFixAt = now()) }
            return
        }
        val state = reduce(before, RecorderEvent.Position(fix)) as RecorderState.Active
        if (state === before) return
        // Dropped as a possible cached position; only the state remembers it.
        if (state.lastFix !== fix) return update { copy(state = state) }
        unsaved.addLast(Triple(state.run.id, state.segments.size - 1, fix))
        val saved = save(::saveFixes)
        update { copy(state = state, saveFailed = !saved, gpsError = false, lastFixAt = now()) }
    }

    /** Location was turned off, or on again. */
    fun onAvailable(isAvailable: Boolean) = update { copy(gpsError = !isAvailable) }
}
