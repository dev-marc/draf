package run.draf.watch

import org.junit.Assert.assertEquals
import run.draf.watch.core.ActivityType
import run.draf.watch.core.Fix
import run.draf.watch.core.NewRun
import run.draf.watch.core.RecorderState
import run.draf.watch.core.elapsedMs
import java.io.File
import kotlin.math.max

/** The recordings in tests/fixtures/synthetic/watch-rules.txt, with the results of the phone app. */
class SharedCase(val name: String, val type: ActivityType, val startedAt: Long, val steps: List<Step>) {
    val run get() = NewRun("run-1", type, startedAt, 330, "Asia/Kolkata")

    data class Step(val kind: String, val t: Long?, val fix: Fix?, val expected: String)

    companion object {
        fun readAll(): List<SharedCase> {
            val cases = mutableListOf<SharedCase>()
            for (line in File(System.getProperty("draf.rules")!!).readLines().filter { it.isNotBlank() && !it.startsWith("#") }) {
                if (line.startsWith("case ")) {
                    val (_, name, id, startedAt) = line.split(" ")
                    val type = ActivityType.of(id)
                    assertEquals(id, type.id)
                    cases += SharedCase(name, type, startedAt.toLong(), mutableListOf())
                } else {
                    val (step, expected) = line.split(" => ")
                    val words = step.split(" ")
                    val t = words.getOrNull(1)?.toLong()
                    val fix = if (words[0] == "fix") Fix(t!!, words[2].toDouble(), words[3].toDouble(), 52.5, 7.5, words[4].toDoubleOrNull()) else null
                    (cases.last().steps as MutableList) += Step(words[0], t, fix, expected)
                }
            }
            return cases
        }
    }

    /** Plays all steps. `play` does one and returns the state after it. */
    fun replay(play: (step: Step, now: Long) -> RecorderState) {
        var now = startedAt
        steps.forEachIndexed { i, step ->
            now = max(now, step.t ?: now)
            check("$name, step ${i + 1} (${step.kind})", step.expected, play(step, now), now)
        }
    }

    private fun check(where: String, expected: String, state: RecorderState, now: Long) {
        if (expected == "idle") return assertEquals(where, RecorderState.Idle, state)
        val (phase, metres, points, elapsed, pace) = expected.split(" ")
        state as RecorderState.Active
        assertEquals(where, phase, if (state.isPaused) "paused" else "recording")
        assertEquals("$where: metres", metres.toDouble(), state.distanceM, 1e-6)
        assertEquals("$where: points", points.toInt(), state.pointCount)
        assertEquals("$where: elapsed", elapsed.toLong(), elapsedMs(state, now))
        val shown = if (state.isPaused) null else state.pace.sPerKm
        assertEquals("$where: has a pace", pace != "-", shown != null)
        if (shown != null) assertEquals("$where: pace", pace.toDouble(), shown, 1e-6)
    }
}
