import type { RunStore } from '../core/ports';
import type { Fix, RunData, RunSummary, Segment } from '../core/types';

type SqlParams = (string | number | null)[];

/** Matches SQLiteDatabase from expo-sqlite; tests use node:sqlite. */
export interface SqlDriver {
  execSync(sql: string): void;
  runSync(sql: string, params: SqlParams): void;
  getAllSync<T>(sql: string, params: SqlParams): T[];
  withTransactionSync(fn: () => void): void;
}

/** One entry per schema version. Never change an entry that was released; add one. */
const MIGRATIONS = [
  `CREATE TABLE runs(
     id TEXT PRIMARY KEY, status TEXT NOT NULL, started_at INTEGER NOT NULL, ended_at INTEGER,
     utc_offset_min INTEGER NOT NULL, time_zone TEXT NOT NULL,
     elapsed_ms INTEGER NOT NULL DEFAULT 0, distance_m REAL NOT NULL DEFAULT 0,
     point_count INTEGER NOT NULL DEFAULT 0);
   -- At most one run is unfinished.
   CREATE UNIQUE INDEX one_unfinished_run ON runs((1)) WHERE status <> 'finished';
   CREATE TABLE segments(
     run_id TEXT NOT NULL, seq INTEGER NOT NULL, started_at INTEGER NOT NULL, ended_at INTEGER,
     PRIMARY KEY(run_id, seq));
   CREATE TABLE fixes(
     run_id TEXT NOT NULL, segment INTEGER NOT NULL, t INTEGER NOT NULL,
     lat REAL NOT NULL, lon REAL NOT NULL, alt REAL, msl_alt REAL, acc REAL,
     PRIMARY KEY(run_id, segment, t));`,
];

const RUN_COLUMNS = `id, status, started_at AS startedAt, ended_at AS endedAt,
  utc_offset_min AS utcOffsetMin, time_zone AS timeZone, elapsed_ms AS elapsedMs,
  distance_m AS distanceM, point_count AS pointCount`;

/** Closes a segment that is still open in the same way as RECOVER in the recorder. */
const CLOSE_AT_LAST_FIX = `UPDATE segments SET ended_at = COALESCE(
    (SELECT MAX(MAX(t), started_at + MAX(t) - MIN(t)) FROM fixes WHERE fixes.run_id = segments.run_id AND segment = seq), started_at)
  WHERE run_id = ? AND ended_at IS NULL`;

function migrate(db: SqlDriver): void {
  // A saved fix must survive power loss.
  db.execSync('PRAGMA journal_mode = WAL');
  db.execSync('PRAGMA synchronous = FULL');
  const rows = db.getAllSync<{ user_version: number }>('PRAGMA user_version', []);
  const version = rows[0]?.user_version ?? 0;
  if (version > MIGRATIONS.length) throw new Error('database_too_new');
  MIGRATIONS.slice(version).forEach((sql, index) => {
    db.withTransactionSync(() => {
      db.execSync(sql);
      db.execSync(`PRAGMA user_version = ${version + index + 1}`);
    });
  });
}

/** Creates or migrates the schema. */
export function createSqlRunStore(db: SqlDriver): RunStore {
  migrate(db);

  function openSegment(runId: string, seq: number, at: number): void {
    db.runSync('INSERT INTO segments(run_id, seq, started_at) VALUES (?, ?, ?)', [runId, seq, at]);
  }

  function selectRuns(where: string, params: SqlParams): RunSummary[] {
    return db.getAllSync<RunSummary>(`SELECT ${RUN_COLUMNS} FROM runs WHERE ${where}`, params);
  }

  function load(run: RunSummary | undefined): RunData | null {
    if (!run) return null;
    const segments = db
      .getAllSync<Segment>(
        `SELECT seq, started_at AS startedAt, ended_at AS endedAt
         FROM segments WHERE run_id = ? ORDER BY seq`,
        [run.id],
      )
      .map((segment) => ({
        ...segment,
        fixes: db.getAllSync<Fix>(
          `SELECT t, lat, lon, alt, msl_alt AS mslAlt, acc
           FROM fixes WHERE run_id = ? AND segment = ? ORDER BY t`,
          [run.id, segment.seq],
        ),
      }));
    return { run, segments };
  }

  return {
    createRun(run) {
      db.withTransactionSync(() => {
        db.runSync(
          `INSERT INTO runs(id, status, started_at, utc_offset_min, time_zone)
           VALUES (?, 'recording', ?, ?, ?)`,
          [run.id, run.startedAt, run.utcOffsetMin, run.timeZone],
        );
        openSegment(run.id, 0, run.startedAt);
      });
    },

    appendFix(runId, segment, fix) {
      db.runSync(
        `INSERT INTO fixes(run_id, segment, t, lat, lon, alt, msl_alt, acc)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`,
        [runId, segment, fix.t, fix.lat, fix.lon, fix.alt, fix.mslAlt, fix.acc],
      );
    },

    pause(runId, at) {
      db.withTransactionSync(() => {
        db.runSync('UPDATE segments SET ended_at = ? WHERE run_id = ? AND ended_at IS NULL', [
          at,
          runId,
        ]);
        db.runSync("UPDATE runs SET status = 'paused' WHERE id = ? AND status = 'recording'", [
          runId,
        ]);
      });
    },

    resume(runId, segment, at) {
      db.withTransactionSync(() => {
        db.runSync(CLOSE_AT_LAST_FIX, [runId]);
        openSegment(runId, segment, at);
        db.runSync("UPDATE runs SET status = 'recording' WHERE id = ?", [runId]);
      });
    },

    finish(runId, at, totals) {
      db.withTransactionSync(() => {
        db.runSync(CLOSE_AT_LAST_FIX, [runId]);
        db.runSync(
          `UPDATE runs SET status = 'finished', ended_at = ?, elapsed_ms = ?, distance_m = ?,
             point_count = ? WHERE id = ?`,
          [at, totals.elapsedMs, totals.distanceM, totals.pointCount, runId],
        );
      });
    },

    loadUnfinished: () => load(selectRuns("status <> 'finished'", [])[0]),
    listFinished: () => selectRuns("status = 'finished' ORDER BY started_at DESC", []),
    loadRun: (id) => load(selectRuns('id = ?', [id])[0]),
  };
}
