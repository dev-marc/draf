package run.draf.watch.data

import android.content.Context
import android.database.Cursor
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import run.draf.watch.core.ActivityType
import run.draf.watch.core.Fix
import run.draf.watch.core.NewRun
import run.draf.watch.core.RunData
import run.draf.watch.core.RunStatus
import run.draf.watch.core.RunStore
import run.draf.watch.core.Segment
import run.draf.watch.core.SegmentData
import run.draf.watch.core.Totals

private const val VERSION = 1

/** With FULL, a position that was stored also survives an empty battery. */
private val PARAMS = SQLiteDatabase.OpenParams.Builder()
    .setJournalMode(SQLiteDatabase.JOURNAL_MODE_WAL)
    .setSynchronousMode(SQLiteDatabase.SYNC_MODE_FULL)
    .build()

/** The tables have the names and columns of the phone app, as far as the watch needs them. */
class SqliteRunStore(context: Context) : SQLiteOpenHelper(context, NAME, VERSION, PARAMS), RunStore {
    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL(
            """CREATE TABLE runs(
                 id TEXT PRIMARY KEY, status TEXT NOT NULL, type TEXT NOT NULL, started_at INTEGER NOT NULL, ended_at INTEGER,
                 utc_offset_min INTEGER NOT NULL, time_zone TEXT NOT NULL,
                 elapsed_ms INTEGER NOT NULL DEFAULT 0, distance_m REAL NOT NULL DEFAULT 0, point_count INTEGER NOT NULL DEFAULT 0)""",
        )
        // At most one run is unfinished.
        db.execSQL("CREATE UNIQUE INDEX one_unfinished_run ON runs((1)) WHERE status <> 'finished'")
        db.execSQL(
            """CREATE TABLE segments(
                 run_id TEXT NOT NULL, seq INTEGER NOT NULL, started_at INTEGER NOT NULL, ended_at INTEGER,
                 PRIMARY KEY(run_id, seq))""",
        )
        db.execSQL(
            """CREATE TABLE fixes(
                 run_id TEXT NOT NULL, segment INTEGER NOT NULL, t INTEGER NOT NULL,
                 lat REAL NOT NULL, lon REAL NOT NULL, alt REAL, msl_alt REAL, acc REAL,
                 PRIMARY KEY(run_id, segment, t))""",
        )
        db.execSQL("CREATE TABLE settings(name TEXT PRIMARY KEY, value TEXT NOT NULL)")
    }

    /** There is only one version yet. */
    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) = error("no_upgrade")

    override fun createRun(run: NewRun) = transaction { db ->
        db.execSQL(
            "INSERT INTO runs(id, status, type, started_at, utc_offset_min, time_zone) VALUES (?, 'recording', ?, ?, ?, ?)",
            arrayOf<Any>(run.id, run.type.id, run.startedAt, run.utcOffsetMin, run.timeZone),
        )
        openSegment(db, run.id, 0, run.startedAt)
    }

    override fun appendFix(runId: String, segment: Int, fix: Fix) = writableDatabase.execSQL(
        // Only the same t again is ignored. IGNORE would also hide other mistakes.
        "INSERT INTO fixes(run_id, segment, t, lat, lon, alt, msl_alt, acc) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING",
        arrayOf<Any?>(runId, segment, fix.t, fix.lat, fix.lon, fix.alt, fix.mslAlt, fix.acc),
    )

    override fun pause(runId: String, at: Long) = transaction { db ->
        setStatus(db, runId, RunStatus.PAUSED)
        db.execSQL("UPDATE segments SET ended_at = ? WHERE run_id = ? AND ended_at IS NULL", arrayOf<Any>(at, runId))
    }

    override fun resume(runId: String, segment: Int, at: Long) = transaction { db ->
        setStatus(db, runId, RunStatus.RECORDING)
        openSegment(db, runId, segment, at)
    }

    override fun finish(runId: String, at: Long, totals: Totals) = transaction { db ->
        db.execSQL("UPDATE segments SET ended_at = ? WHERE run_id = ? AND ended_at IS NULL", arrayOf<Any>(at, runId))
        db.execSQL(
            "UPDATE runs SET status = 'finished', ended_at = ?, elapsed_ms = ?, distance_m = ?, point_count = ? WHERE id = ?",
            arrayOf<Any>(at, totals.elapsedMs, totals.distanceM, totals.pointCount, runId),
        )
    }

    override fun loadUnfinished(): RunData? {
        val db = writableDatabase
        return db.rawQuery("SELECT id, status, type, started_at, utc_offset_min, time_zone FROM runs WHERE status <> 'finished'", null)
            .use { row ->
                if (!row.moveToFirst()) return null
                val run = NewRun(row.getString(0), ActivityType.of(row.getString(2)), row.getLong(3), row.getInt(4), row.getString(5))
                RunData(run, RunStatus.entries.first { it.id == row.getString(1) }, loadSegments(db, run.id))
            }
    }

    fun lastType(): ActivityType = try {
        readableDatabase.rawQuery("SELECT value FROM settings WHERE name = 'type'", null)
            .use { ActivityType.of(if (it.moveToFirst()) it.getString(0) else null) }
    } catch (_: Exception) {
        ActivityType.FIRST
    }

    /** Not remembering the choice must never stop an activity. */
    fun saveType(type: ActivityType) {
        try {
            writableDatabase.execSQL("INSERT OR REPLACE INTO settings(name, value) VALUES ('type', ?)", arrayOf(type.id))
        } catch (_: Exception) {
            // The choice still counts until Draf closes.
        }
    }

    private fun loadSegments(db: SQLiteDatabase, runId: String): List<SegmentData> =
        db.rawQuery("SELECT seq, started_at, ended_at FROM segments WHERE run_id = ? ORDER BY seq", arrayOf(runId))
            .map { Segment(it.getInt(0), it.getLong(1), if (it.isNull(2)) null else it.getLong(2)) }
            .map { segment ->
                SegmentData(
                    segment,
                    db.rawQuery(
                        "SELECT t, lat, lon, alt, msl_alt, acc FROM fixes WHERE run_id = ? AND segment = ? ORDER BY t",
                        arrayOf(runId, segment.seq.toString()),
                    ).map { Fix(it.getLong(0), it.getDouble(1), it.getDouble(2), it.doubleOrNull(3), it.doubleOrNull(4), it.doubleOrNull(5)) },
                )
            }

    private fun setStatus(db: SQLiteDatabase, runId: String, status: RunStatus) =
        db.execSQL("UPDATE runs SET status = ? WHERE id = ?", arrayOf(status.id, runId))

    private fun openSegment(db: SQLiteDatabase, runId: String, seq: Int, at: Long) =
        db.execSQL("INSERT INTO segments(run_id, seq, started_at) VALUES (?, ?, ?)", arrayOf<Any>(runId, seq, at))

    private fun transaction(write: (SQLiteDatabase) -> Unit) {
        val db = writableDatabase
        db.beginTransaction()
        try {
            write(db)
            db.setTransactionSuccessful()
        } finally {
            db.endTransaction()
        }
    }

    companion object {
        const val NAME = "draf.db"
    }
}

private fun Cursor.doubleOrNull(column: Int): Double? = if (isNull(column)) null else getDouble(column)

private fun <T> Cursor.map(read: (Cursor) -> T): List<T> = use { buildList { while (it.moveToNext()) add(read(it)) } }
