package run.draf.watch

import run.draf.watch.core.Fix
import run.draf.watch.core.LocationSource
import run.draf.watch.core.NewRun
import run.draf.watch.core.RunData
import run.draf.watch.core.RunStore
import run.draf.watch.core.Totals

class FakeSource : LocationSource {
    val calls = mutableListOf<String>()
    var fails = false

    private fun call(name: String) {
        calls += name
        if (fails && name in setOf("search", "start", "resume")) throw SecurityException("no")
    }

    override fun search() = call("search")
    override fun start(elapsedMs: Long) = call("start")
    override fun pause() = call("pause")
    override fun resume(elapsedMs: Long) = call("resume")
    override fun stop() = call("stop")
}

/** A real store that can be full. */
class FailingStore(private val store: RunStore) : RunStore {
    var isFull = false
    var losesFixes = false

    private fun write(action: () -> Unit) = if (isFull) throw IllegalStateException("full") else action()

    override fun createRun(run: NewRun) = write { store.createRun(run) }
    override fun appendFix(runId: String, segment: Int, fix: Fix) = if (losesFixes) throw IllegalStateException("full") else write { store.appendFix(runId, segment, fix) }
    override fun pause(runId: String, at: Long) = write { store.pause(runId, at) }
    override fun resume(runId: String, segment: Int, at: Long) = write { store.resume(runId, segment, at) }
    override fun finish(runId: String, at: Long, totals: Totals) = write { store.finish(runId, at, totals) }
    override fun loadUnfinished(): RunData? = if (isFull) throw IllegalStateException("full") else store.loadUnfinished()
}

const val T0 = 1_798_031_101_000L

/** `metres` north of a made-up point in the South Atlantic, `s` seconds after T0. */
fun fixAt(s: Int, metres: Double, acc: Double? = 5.0) = Fix(T0 + s * 1000L, -45 + metres / 111195, -30.0, 52.5, 7.5, acc)
