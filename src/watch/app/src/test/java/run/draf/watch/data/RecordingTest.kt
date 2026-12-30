package run.draf.watch.data

import android.database.sqlite.SQLiteConstraintException
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import run.draf.watch.FailingStore
import run.draf.watch.FakeSource
import run.draf.watch.SharedCase
import run.draf.watch.T0
import run.draf.watch.core.ActivityType
import run.draf.watch.core.Controller
import run.draf.watch.core.GpsStatus
import run.draf.watch.core.NewRun
import run.draf.watch.core.RecorderState
import run.draf.watch.core.RunStore
import run.draf.watch.core.elapsedMs
import run.draf.watch.fixAt

/** The controller with the real SQLite of Android. */
@RunWith(AndroidJUnit4::class)
class RecordingTest {
    private val stores = mutableListOf<SqliteRunStore>()
    private val source = FakeSource()
    private var now = T0
    private var runs = 0

    /** Another connection to the same file, as after the app was killed. */
    private fun open() = SqliteRunStore(ApplicationProvider.getApplicationContext()).also { stores += it }
    private fun controller(store: RunStore) =
        Controller(store, source, { now }) { type -> NewRun("run-${++runs}", type, now, 60, "Europe/Amsterdam") }

    private val Controller.active get() = view.value.state as RecorderState.Active
    private fun Controller.move(from: Int, to: Int) {
        for (s in from..to) {
            now = T0 + s * 1000L
            onFix(fixAt(s, s * 4.0))
        }
    }

    private fun SqliteRunStore.rows(sql: String): List<String> = readableDatabase.rawQuery(sql, null).use { row ->
        buildList { while (row.moveToNext()) add((0 until row.columnCount).joinToString("|") { row.getString(it) ?: "null" }) }
    }

    @After
    fun close() = stores.forEach { it.close() }

    @Test
    fun `the whole recording gives the results of the phone app, also after the app was killed`() {
        var kills = 0
        for (case in SharedCase.readAll()) {
            now = case.startedAt
            ApplicationProvider.getApplicationContext<android.content.Context>().deleteDatabase(SqliteRunStore.NAME)
            var store = open()
            var controller = controller(store)
            controller.start(case.type)
            case.replay { step, time ->
                now = time
                // The clock of the watch was set back.
                if (step.kind != "fix" && step.t != null) now = step.t
                when (step.kind) {
                    "fix" -> controller.onFix(step.fix!!)
                    "pause" -> controller.pause()
                    "resume" -> controller.resume()
                    "stop" -> controller.stop()
                    else -> {
                        kills++
                        controller = controller(open())
                        controller.recover()
                    }
                }
                controller.view.value.state
            }
            store.close()
        }
        assertTrue(kills >= 5)
    }

    @Test
    fun `stores an activity completely`() {
        val store = open()
        val controller = controller(store)
        controller.start(ActivityType.TRAIL)
        controller.move(1, 5)
        now = T0 + 6000
        controller.pause()
        now = T0 + 20_000
        controller.resume()
        controller.move(21, 23)
        now = T0 + 24_000
        controller.pause()
        controller.stop()
        val saved = controller.view.value.saved!!
        assertEquals(10_000L, saved.totals.elapsedMs)
        assertEquals(24.0, saved.totals.distanceM, 0.01)
        assertEquals(8, saved.totals.pointCount)
        assertEquals(listOf("run-1|finished|trail|$T0|${T0 + 24_000}|60|Europe/Amsterdam|10000|8"),
            store.rows("SELECT id, status, type, started_at, ended_at, utc_offset_min, time_zone, elapsed_ms, point_count FROM runs"))
        assertEquals(listOf("0|$T0|${T0 + 6000}", "1|${T0 + 20_000}|${T0 + 24_000}"), store.rows("SELECT seq, started_at, ended_at FROM segments ORDER BY seq"))
        assertEquals(listOf("0|5", "1|3"), store.rows("SELECT segment, count(*) FROM fixes GROUP BY segment"))
        assertEquals(listOf("${T0 + 1000}|52.5|7.5|5"), store.rows("SELECT t, alt, msl_alt, acc FROM fixes ORDER BY t LIMIT 1"))
        assertEquals(listOf("start", "pause", "resume", "pause", "stop"), source.calls)
    }

    @Test
    fun `a stored position survives an empty battery`() {
        val db = open().writableDatabase
        fun pragma(name: String) = db.rawQuery("PRAGMA $name", null).use { it.moveToFirst(); it.getString(0) }
        assertEquals("wal", pragma("journal_mode"))
        assertEquals("2", pragma("synchronous"))
    }

    @Test
    fun `every position is stored at once`() {
        val controller = controller(open())
        controller.start(ActivityType.ROAD)
        val other = open()
        for (s in 1..5) {
            controller.move(s, s)
            assertEquals(listOf("$s"), other.rows("SELECT count(*) FROM fixes"))
        }
    }

    @Test
    fun `an interrupted recording waits for the runner`() {
        controller(open()).run {
            start(ActivityType.ROAD)
            move(1, 5)
        }
        source.calls.clear()
        val store = open()
        val controller = controller(store)
        controller.recover()
        assertEquals(T0 + 5000, controller.active.interruptedAt)
        assertTrue(controller.active.isPaused)
        assertEquals("nothing starts by itself", emptyList<String>(), source.calls)
        assertEquals(listOf("paused"), store.rows("SELECT status FROM runs"))
        controller.stop()
        assertEquals(5000L, controller.view.value.saved!!.totals.elapsedMs)
        assertNull(open().loadUnfinished())
    }

    @Test
    fun `a full storage loses nothing, and stopping waits`() {
        val real = open()
        val store = FailingStore(real)
        val controller = controller(store)
        controller.start(ActivityType.ROAD)
        controller.move(1, 3)
        store.isFull = true
        controller.move(4, 6)
        assertTrue(controller.view.value.saveFailed)
        assertEquals("the runner sees the real distance", 20.0, controller.active.distanceM, 0.01)
        controller.pause()
        assertFalse("not paused, because that could not be stored", controller.active.isPaused)
        store.isFull = false
        controller.pause()
        assertFalse(controller.view.value.saveFailed)
        assertEquals(listOf("6"), real.rows("SELECT count(*) FROM fixes"))
        store.isFull = true
        controller.stop()
        assertTrue(controller.active.isPaused)
        assertTrue(controller.view.value.saveFailed)
        controller.resume()
        assertTrue(controller.active.isPaused)
        assertEquals("GPS is off again", "pause", source.calls.last())
        store.isFull = false
        controller.stop()
        assertNotNull(controller.view.value.saved)
        assertFalse(controller.view.value.saveFailed)
    }

    @Test
    fun `the warning goes away when storing works again`() {
        val real = open()
        val store = FailingStore(real)
        val controller = controller(store)
        controller.start(ActivityType.ROAD)
        store.isFull = true
        controller.move(1, 3)
        assertTrue(controller.view.value.saveFailed)
        store.isFull = false
        controller.move(4, 4)
        assertFalse(controller.view.value.saveFailed)
        assertEquals(listOf("4"), real.rows("SELECT count(*) FROM fixes"))
    }

    @Test
    fun `stopping first stores the positions that are still waiting`() {
        val real = open()
        val store = FailingStore(real)
        val controller = controller(store)
        controller.start(ActivityType.ROAD)
        store.losesFixes = true
        controller.move(1, 3)
        controller.pause()
        assertTrue(controller.active.isPaused)
        controller.stop()
        assertTrue("still there", controller.active.isPaused)
        store.losesFixes = false
        controller.stop()
        assertEquals(3, controller.view.value.saved!!.totals.pointCount)
        assertEquals(listOf("3"), real.rows("SELECT count(*) FROM fixes"))
    }

    @Test
    fun `resuming, recovering and starting do nothing during a recording`() {
        val controller = controller(open())
        controller.start(ActivityType.ROAD)
        controller.move(1, 2)
        val before = controller.view.value
        controller.resume()
        controller.recover()
        controller.start(ActivityType.CYCLING)
        controller.stop()
        assertEquals(before, controller.view.value)
        assertEquals(listOf("start"), source.calls)
    }

    @Test
    fun `does not start without GPS or storage, and searches again`() {
        val store = FailingStore(open())
        val controller = controller(store)
        controller.search()
        source.fails = true
        controller.start(ActivityType.ROAD)
        assertTrue(controller.view.value.startFailed)
        assertEquals(RecorderState.Idle, controller.view.value.state)
        source.fails = false
        store.isFull = true
        source.calls.clear()
        controller.search()
        controller.start(ActivityType.ROAD)
        assertTrue(controller.view.value.saveFailed)
        assertFalse(controller.view.value.startFailed)
        assertEquals(RecorderState.Idle, controller.view.value.state)
        assertEquals(listOf("search", "start", "stop", "search"), source.calls)
        store.isFull = false
        controller.start(ActivityType.ROAD)
        assertFalse(controller.active.isPaused)
        assertFalse(controller.view.value.saveFailed)
    }

    @Test
    fun `an unfinished recording that cannot be read is never replaced`() {
        controller(open()).run {
            start(ActivityType.ROAD)
            move(1, 5)
        }
        val store = FailingStore(open()).apply { isFull = true }
        val controller = controller(store)
        controller.recover()
        controller.start(ActivityType.CYCLING)
        assertEquals(RecorderState.Idle, controller.view.value.state)
        assertTrue(controller.view.value.saveFailed)
        store.isFull = false
        controller.start(ActivityType.CYCLING)
        assertEquals("the old recording comes back instead", ActivityType.ROAD, controller.active.run.type)
    }

    @Test
    fun `resuming fails when GPS refuses`() {
        val controller = controller(open())
        controller.start(ActivityType.ROAD)
        controller.move(1, 3)
        controller.pause()
        source.fails = true
        controller.resume()
        assertTrue(controller.active.isPaused)
        assertTrue(controller.view.value.startFailed)
        assertFalse(controller.view.value.saveFailed)
        source.fails = false
        controller.resume()
        assertFalse(controller.active.isPaused)
        assertFalse(controller.view.value.startFailed)
    }

    @Test
    fun `positions from before the start are not part of the activity`() {
        val store = open()
        val controller = controller(store)
        controller.search()
        controller.onFix(fixAt(-5, 0.0))
        assertEquals(GpsStatus.OK, controller.view.value.gps(now))
        controller.start(ActivityType.ROAD)
        assertEquals(GpsStatus.SEARCHING, controller.view.value.gps(now))
        assertEquals(listOf("0"), store.rows("SELECT count(*) FROM fixes"))
        assertEquals("GPS stays on", listOf("search", "start"), source.calls)
    }

    @Test
    fun `the status of GPS`() {
        val controller = controller(open())
        controller.start(ActivityType.ROAD)
        controller.move(1, 2)
        assertEquals(GpsStatus.OK, controller.view.value.gps(now + 10_000))
        assertEquals(GpsStatus.SEARCHING, controller.view.value.gps(now + 10_001))
        controller.onFix(fixAt(3, 12.0, acc = 31.0))
        assertEquals(GpsStatus.WEAK, controller.view.value.gps(now))
        controller.onAvailable(false)
        assertEquals(GpsStatus.SEARCHING, controller.view.value.gps(now))
    }

    @Test
    fun `searching never touches a recording`() {
        val controller = controller(open())
        controller.start(ActivityType.ROAD)
        controller.move(1, 2)
        controller.search()
        controller.stopSearch()
        assertEquals(listOf("start"), source.calls)
        assertEquals(2000, elapsedMs(controller.active, now))
    }

    @Test
    fun `there is never a second unfinished activity`() {
        val store = open()
        store.createRun(NewRun("a", ActivityType.ROAD, T0, 60, "Europe/Amsterdam"))
        assertThrows(SQLiteConstraintException::class.java) { store.createRun(NewRun("b", ActivityType.ROAD, T0, 60, "Europe/Amsterdam")) }
        assertEquals("nothing is half stored", listOf("a"), store.rows("SELECT run_id FROM segments"))
        store.appendFix("a", 0, fixAt(1, 0.0))
        store.appendFix("a", 0, fixAt(1, 9.0))
        assertEquals(listOf("1"), store.rows("SELECT count(*) FROM fixes"))
    }

    @Test
    fun `remembers the type`() {
        assertEquals(ActivityType.ROAD, open().lastType())
        open().saveType(ActivityType.CYCLING)
        assertEquals(ActivityType.CYCLING, open().lastType())
    }
}
