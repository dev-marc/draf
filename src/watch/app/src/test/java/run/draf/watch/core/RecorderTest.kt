package run.draf.watch.core

import org.junit.Assert.assertEquals
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test
import run.draf.watch.SharedCase
import run.draf.watch.T0
import run.draf.watch.fixAt

class RecorderTest {
    @Test
    fun `gives the results of the phone app`() {
        val cases = SharedCase.readAll()
        assertEquals(ActivityType.entries.toSet(), cases.map { it.type }.toSet())
        assertTrue(cases.sumOf { it.steps.size } > 1000)
        for (case in cases.filter { case -> case.steps.none { it.kind == "kill" } }) {
            var state = reduce(RecorderState.Idle, RecorderEvent.Start(case.run))
            case.replay { step, _ ->
                state = reduce(
                    state,
                    when (step.kind) {
                        "fix" -> RecorderEvent.Position(step.fix!!)
                        "pause" -> RecorderEvent.Pause(step.t!!)
                        "resume" -> RecorderEvent.Resume(step.t!!)
                        else -> RecorderEvent.Stop
                    },
                )
                state
            }
        }
    }

    @Test
    fun `ignores what cannot be a position`() {
        val state = reduce(RecorderState.Idle, RecorderEvent.Start(NewRun("a", ActivityType.ROAD, T0, 60, "Europe/Amsterdam")))
        for (fix in listOf(fixAt(1, 0.0).copy(lat = Double.NaN), fixAt(1, 0.0).copy(lat = 91.0), fixAt(1, 0.0).copy(lon = -181.0))) {
            assertSame(state, reduce(state, RecorderEvent.Position(fix)))
        }
    }

    @Test
    fun `an unknown type counts as the first one`() = assertEquals(ActivityType.ROAD, ActivityType.of("swimming"))

    @Test
    fun `stop needs two whole seconds`() {
        assertEquals(0f, holdProgress(null, 5000))
        assertTrue(holdProgress(1000, 2999) < 1f)
        assertEquals(1f, holdProgress(1000, 3000))
        assertEquals(0f, holdProgress(1000, 500))
    }
}
