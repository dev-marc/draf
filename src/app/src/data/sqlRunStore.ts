import { ACTIVITY_TYPES, FIRST_TYPE, type ActivityType } from '../core/activityType';
import { labelKey, sortLabels } from '../core/labels';
import type {
  ActivityStore, BackupStore, CloudBackup, CloudStore, LabelStore, Language, OnboardingStore, RunStore, SettingsStore, ShareStore,
} from '../core/ports';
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
  `ALTER TABLE runs ADD COLUMN backed_up INTEGER NOT NULL DEFAULT 0;
   -- Runs of a restore that is not complete yet. They are hidden.
   CREATE TABLE restoring(run_id TEXT PRIMARY KEY);
   CREATE TABLE settings(name TEXT PRIMARY KEY, value INTEGER NOT NULL);`,
  // 1: analysed. 0: not yet. Below 0: the number of attempts that were cut off, as -1, -2 and so on.
  'ALTER TABLE runs ADD COLUMN analyzed INTEGER NOT NULL DEFAULT 0',
  `CREATE TABLE shares(
     id TEXT PRIMARY KEY, run_id TEXT NOT NULL, status TEXT NOT NULL, secret TEXT NOT NULL,
     delete_code TEXT NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER);
   CREATE TABLE trim_extras(run_id TEXT PRIMARY KEY, start REAL NOT NULL, finish REAL NOT NULL);`,
  `CREATE TABLE cloud_backups(
     id TEXT PRIMARY KEY, role TEXT NOT NULL, access_key TEXT NOT NULL, closed INTEGER NOT NULL DEFAULT 0,
     contact_at INTEGER, last_at INTEGER);
   CREATE UNIQUE INDEX one_cloud_backup_in_use ON cloud_backups(role) WHERE role <> 'retired';
   -- state: waiting, uploaded, too_large or removing. A run without a row is waiting too.
   CREATE TABLE cloud_files(
     backup_id TEXT NOT NULL, run_id TEXT NOT NULL, state TEXT NOT NULL, since INTEGER,
     PRIMARY KEY(backup_id, run_id));`,
  // Null: the name from Draf. A cloud file can now also be in the state 'renamed': delete it, and then upload it again.
  'ALTER TABLE runs ADD COLUMN name TEXT',
  // Null: not known. Every run is analysed again to get it.
  `ALTER TABLE runs ADD COLUMN moving_s REAL;
   UPDATE runs SET analyzed = 0`,
  // Before this, everything was running.
  "ALTER TABLE runs ADD COLUMN type TEXT NOT NULL DEFAULT 'road'",
  'ALTER TABLE runs ADD COLUMN description TEXT',
  // Sharing with a link is gone.
  'DROP TABLE shares',
  // The key is the label without capitals, so that a label exists only once. A run that is being restored can have a label that is not in
  // `labels` yet. The names of the standard labels are never changed; see core/labels.ts.
  `CREATE TABLE labels(key TEXT PRIMARY KEY, label TEXT NOT NULL, hidden INTEGER NOT NULL DEFAULT 0);
   INSERT INTO labels(key, label) VALUES ('draf:race', 'draf:race'), ('draf:recovery', 'draf:recovery');
   CREATE TABLE run_labels(run_id TEXT NOT NULL, key TEXT NOT NULL, label TEXT NOT NULL, PRIMARY KEY(run_id, key));
   CREATE INDEX run_labels_by_key ON run_labels(key);`,
];

/** Settings only hold numbers. Never change one. */
const LANGUAGES: Record<Language, number> = { en: 1, nl: 2 };
const TYPES: Record<ActivityType, number> = { road: 1, trail: 2, walking: 3, cycling: 4, mountainbiking: 5, bootcamp: 6, swimming: 7 };

const VISIBLE = "status = 'finished' AND id NOT IN (SELECT run_id FROM restoring)";

/** Keeps the time since when it was already waiting. */
const REPLACE = `UPDATE cloud_files
  SET since = CASE WHEN state IN ('waiting', 'renamed') THEN since ELSE ? END, state = 'renamed'`;

/** Of analysing a run: Android can close the app halfway, but a run that makes the app crash must not do that at every start. */
const MAX_ATTEMPTS = 3;

/** Eight values per fix; SQLite accepts at least 999 per statement. */
const FIXES_PER_INSERT = 100;

const RUN_COLUMNS = `id, status, type, started_at AS startedAt, ended_at AS endedAt,
  utc_offset_min AS utcOffsetMin, time_zone AS timeZone, elapsed_ms AS elapsedMs,
  distance_m AS distanceM, moving_s AS movingS, point_count AS pointCount, name, description`;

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
  if (version === MIGRATIONS.length) return;
  db.withTransactionSync(() => {
    MIGRATIONS.slice(version).forEach((sql) => db.execSync(sql));
    // Only a new database gets this value, so an update from an older version never shows the onboarding.
    // In the same transaction: a first launch that is cut off is still a first launch the next time.
    if (version === 0) db.execSync("INSERT INTO settings(name, value) VALUES ('onboarding', 1)");
    db.execSync(`PRAGMA user_version = ${MIGRATIONS.length}`);
  });
}

/** Creates or migrates the schema. */
export function createSqlRunStore(
  db: SqlDriver,
): RunStore & BackupStore & ActivityStore & OnboardingStore & ShareStore & SettingsStore & CloudStore & LabelStore {
  migrate(db);

  function openSegment(runId: string, seq: number, at: number): void {
    db.runSync('INSERT INTO segments(run_id, seq, started_at) VALUES (?, ?, ?)', [runId, seq, at]);
  }

  function selectRuns(where: string, params: SqlParams): RunSummary[] {
    const runs = db.getAllSync<Omit<RunSummary, 'labels'>>(`SELECT ${RUN_COLUMNS} FROM runs WHERE ${where}`, params);
    if (runs.length === 0) return [];
    const one = runs.length === 1 ? runs[0]!.id : null;
    // As it is written in the list of labels, also when another phone wrote it with other capitals.
    const labels = db.getAllSync<{ runId: string; label: string }>(
      `SELECT run_id AS runId, COALESCE(labels.label, run_labels.label) AS label
       FROM run_labels LEFT JOIN labels ON labels.key = run_labels.key ${one === null ? '' : 'WHERE run_id = ?'}`,
      one === null ? [] : [one],
    );
    const byRun = new Map<string, string[]>();
    for (const { runId, label } of labels) byRun.set(runId, [...(byRun.get(runId) ?? []), label]);
    return runs.map((run) => ({ ...run, labels: sortLabels(byRun.get(run.id) ?? []) }));
  }

  function saveRunLabels(runId: string, labels: readonly string[]): void {
    for (const label of labels) db.runSync('INSERT INTO run_labels(run_id, key, label) VALUES (?, ?, ?)', [runId, labelKey(label), label]);
  }

  function addLabel(label: string): void {
    db.runSync('INSERT INTO labels(key, label) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET hidden = 0', [labelKey(label), label]);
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

  function setting(name: string): number | null {
    return db.getAllSync<{ value: number }>('SELECT value FROM settings WHERE name = ?', [name])[0]?.value ?? null;
  }

  function saveSetting(name: string, value: number): void {
    db.runSync('INSERT OR REPLACE INTO settings(name, value) VALUES (?, ?)', [name, value]);
  }

  function discardRestored(): void {
    if (db.getAllSync('SELECT run_id FROM restoring LIMIT 1', []).length === 0) return;
    db.withTransactionSync(() => {
      db.execSync(`DELETE FROM fixes WHERE run_id IN (SELECT run_id FROM restoring);
        DELETE FROM segments WHERE run_id IN (SELECT run_id FROM restoring);
        DELETE FROM run_labels WHERE run_id IN (SELECT run_id FROM restoring);
        DELETE FROM runs WHERE id IN (SELECT run_id FROM restoring);
        DELETE FROM restoring;`);
    });
  }

  function forgetCloudBackup(id: string): void {
    db.runSync('DELETE FROM cloud_files WHERE backup_id = ?', [id]);
    db.runSync('DELETE FROM cloud_backups WHERE id = ?', [id]);
  }

  try {
    // Left behind when the app was closed during a restore.
    discardRestored();
  } catch {
    // Still hidden: recording must also work when the storage is full.
  }

  return {
    createRun(run) {
      db.withTransactionSync(() => {
        db.runSync(
          `INSERT INTO runs(id, status, type, started_at, utc_offset_min, time_zone)
           VALUES (?, 'recording', ?, ?, ?, ?)`,
          [run.id, run.type, run.startedAt, run.utcOffsetMin, run.timeZone],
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
    listFinished: () => selectRuns(`${VISIBLE} ORDER BY started_at DESC`, []),
    loadRun: (id) => load(selectRuns('id = ?', [id])[0]),

    nextUnanalyzed: () =>
      selectRuns(`${VISIBLE} AND analyzed BETWEEN ? AND 0 ORDER BY analyzed DESC, started_at DESC LIMIT 1`, [1 - MAX_ATTEMPTS])[0]?.id ?? null,

    startAnalysis: (id) => db.runSync('UPDATE runs SET analyzed = analyzed - 1 WHERE id = ? AND analyzed <= 0', [id]),
    finishAnalysis: (id) => db.runSync('UPDATE runs SET analyzed = 1 WHERE id = ?', [id]),

    saveAnalysis: (id, { distanceM, movingS }) =>
      db.runSync(
        "UPDATE runs SET distance_m = ?, moving_s = ?, analyzed = 1 WHERE id = ? AND status = 'finished'", [distanceM, movingS, id],
      ),

    isBackedUp: (id) => selectRuns(`${VISIBLE} AND backed_up = 1 AND id = ?`, [id]).length > 0,

    deleteRun(id) {
      db.withTransactionSync(() => {
        const [run] = selectRuns(`${VISIBLE} AND id = ?`, [id]);
        if (!run) throw new Error('run_not_found');
        db.runSync('DELETE FROM fixes WHERE run_id = ?', [id]);
        db.runSync('DELETE FROM segments WHERE run_id = ?', [id]);
        db.runSync('DELETE FROM run_labels WHERE run_id = ?', [id]);
        db.runSync('DELETE FROM runs WHERE id = ?', [id]);
        db.runSync('DELETE FROM trim_extras WHERE run_id = ?', [id]);
        // Also when it is still waiting: its upload can be under way.
        db.runSync("UPDATE cloud_files SET state = 'removing' WHERE run_id = ?", [id]);
      });
    },

    trimExtra: (runId) =>
      db.getAllSync<{ start: number; finish: number }>('SELECT start, finish FROM trim_extras WHERE run_id = ?', [runId])[0] ?? null,

    saveTrimExtra: (runId, { start, finish }) =>
      db.runSync('INSERT INTO trim_extras(run_id, start, finish) VALUES (?, ?, ?)', [runId, start, finish]),

    editRun(id, { type, name, description, labels }, figures, at, made = []) {
      db.withTransactionSync(() => {
        if (selectRuns(`${VISIBLE} AND id = ?`, [id]).length === 0) throw new Error('run_not_found');
        db.runSync('UPDATE runs SET type = ?, name = ?, description = ? WHERE id = ?', [type, name, description, id]);
        made.forEach(addLabel);
        db.runSync('DELETE FROM run_labels WHERE run_id = ?', [id]);
        saveRunLabels(id, labels);
        if (figures) {
          db.runSync('UPDATE runs SET distance_m = ?, moving_s = ?, analyzed = 1 WHERE id = ?', [figures.distanceM, figures.movingS, id]);
        }
        // Also when it is waiting: its upload, with the old data, can be under way.
        db.runSync(`${REPLACE} WHERE run_id = ? AND state <> 'removing'`, [at, id]);
      });
    },

    listLabels() {
      const rows = db.getAllSync<{ label: string; hidden: number; count: number }>(
        `SELECT label, hidden, (SELECT COUNT(*) FROM run_labels JOIN runs ON runs.id = run_id WHERE run_labels.key = labels.key AND ${VISIBLE}) AS count
         FROM labels`, []);
      return sortLabels(rows.map(({ label }) => label)).map((label) => {
        const { hidden, count } = rows.find((row) => row.label === label)!;
        return { label, isHidden: hidden === 1, count };
      });
    },
    addLabel,
    setLabelHidden: (label, isHidden) => db.runSync('UPDATE labels SET hidden = ? WHERE key = ?', [isHidden ? 1 : 0, labelKey(label)]),

    deleteLabel(label, at) {
      const key = labelKey(label);
      db.withTransactionSync(() => {
        // Also when it is waiting, as in editRun.
        db.runSync(`${REPLACE} WHERE run_id IN (SELECT run_id FROM run_labels WHERE key = ?) AND state <> 'removing'`, [at, key]);
        db.runSync('DELETE FROM run_labels WHERE key = ?', [key]);
        db.runSync('DELETE FROM labels WHERE key = ?', [key]);
      });
    },

    alwaysShowsMap: () => setting('always_show_map') === 1,
    setAlwaysShowsMap: (on) => saveSetting('always_show_map', on ? 1 : 0),

    language() {
      const value = setting('language');
      return value === LANGUAGES.en ? 'en' : value === LANGUAGES.nl ? 'nl' : null;
    },
    setLanguage: (language) => saveSetting('language', LANGUAGES[language]),
    protectsExport: () => setting('export_password') !== 0,
    setProtectsExport: (on) => saveSetting('export_password', on ? 1 : 0),
    lastType() {
      const value = setting('last_type');
      return ACTIVITY_TYPES.find((type) => TYPES[type] === value) ?? FIRST_TYPE;
    },
    setLastType: (type) => saveSetting('last_type', TYPES[type]),
    sharesPart(part) {
      const value = setting(`share_${part}`);
      return value === null ? null : value === 1;
    },
    setSharesPart: (part, on) => saveSetting(`share_${part}`, on ? 1 : 0),

    needsOnboarding: () => setting('onboarding') === 1,
    finishOnboarding: () => saveSetting('onboarding', 0),

    backupState: () => ({
      lastBackupAt: setting('last_backup_at'),
      missing: db.getAllSync<{ n: number }>(`SELECT COUNT(*) AS n FROM runs WHERE ${VISIBLE} AND backed_up = 0`, [])[0]?.n ?? 0,
    }),

    confirmBackup(runIds, at) {
      db.withTransactionSync(() => {
        runIds.forEach((id) => db.runSync('UPDATE runs SET backed_up = 1 WHERE id = ?', [id]));
        saveSetting('last_backup_at', at);
      });
    },

    hasRun: (id) => selectRuns('id = ?', [id]).length > 0,

    addRestored({ run, segments }, isInExport = true) {
      db.withTransactionSync(() => {
        db.runSync('INSERT INTO restoring(run_id) VALUES (?)', [run.id]);
        db.runSync(
          `INSERT INTO runs(id, status, type, started_at, ended_at, utc_offset_min, time_zone, elapsed_ms,
             distance_m, point_count, name, description, backed_up)
           VALUES (?, 'finished', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [run.id, run.type, run.startedAt, run.endedAt, run.utcOffsetMin, run.timeZone, run.elapsedMs,
            run.distanceM, run.pointCount, run.name, run.description, isInExport ? 1 : 0],
        );
        saveRunLabels(run.id, run.labels);
        for (const { seq, startedAt, endedAt, fixes } of segments) {
          db.runSync('INSERT INTO segments(run_id, seq, started_at, ended_at) VALUES (?, ?, ?, ?)', [
            run.id, seq, startedAt, endedAt,
          ]);
          for (let i = 0; i < fixes.length; i += FIXES_PER_INSERT) {
            const part = fixes.slice(i, i + FIXES_PER_INSERT);
            db.runSync(
              `INSERT INTO fixes(run_id, segment, t, lat, lon, alt, msl_alt, acc)
               VALUES ${part.map(() => '(?, ?, ?, ?, ?, ?, ?, ?)').join(', ')}`,
              part.flatMap((f) => [run.id, seq, f.t, f.lat, f.lon, f.alt, f.mslAlt, f.acc]),
            );
          }
        }
      });
    },

    commitRestored() {
      db.withTransactionSync(() => {
        // One that is hidden stays hidden.
        db.runSync(
          `INSERT INTO labels(key, label) SELECT key, MIN(label) FROM run_labels
           WHERE run_id IN (SELECT run_id FROM restoring) GROUP BY key ON CONFLICT(key) DO NOTHING`, []);
        db.runSync('DELETE FROM restoring', []);
      });
    },

    discardRestored,

    cloudBackups: (role) =>
      db.getAllSync<Omit<CloudBackup, 'isClosed'> & { closed: number }>(
        `SELECT id, access_key AS accessKey, closed, contact_at AS contactAt, last_at AS lastAt
         FROM cloud_backups WHERE role = ?`,
        [role],
      ).map(({ closed, ...backup }) => ({ ...backup, isClosed: closed === 1 })),

    addCloudBackup({ id, accessKey, role }) {
      db.withTransactionSync(() => {
        if (role === 'next') db.runSync("UPDATE cloud_backups SET role = 'retired' WHERE role = 'next'", []);
        db.runSync('INSERT INTO cloud_backups(id, role, access_key) VALUES (?, ?, ?)', [id, role, accessKey]);
      });
      return { id, accessKey, isClosed: false, contactAt: null, lastAt: null };
    },

    promoteCloudBackup(id) {
      db.withTransactionSync(() => {
        db.runSync("UPDATE cloud_backups SET role = 'retired' WHERE role = 'current'", []);
        db.runSync("UPDATE cloud_backups SET role = 'current' WHERE id = ?", [id]);
      });
    },

    closeCloudBackup: (id) => db.runSync('UPDATE cloud_backups SET closed = 1 WHERE id = ?', [id]),
    forgetCloudBackup: (id) => db.withTransactionSync(() => forgetCloudBackup(id)),
    saveCloudContact: (id, at) => db.runSync('UPDATE cloud_backups SET contact_at = ? WHERE id = ?', [at, id]),

    noteWaiting: (id, at) =>
      db.runSync(
        `INSERT INTO cloud_files(backup_id, run_id, state, since)
         SELECT ?, id, 'waiting', ? FROM runs WHERE ${VISIBLE} ON CONFLICT DO NOTHING`,
        [id, at],
      ),

    nextCloudFile(id) {
      const file = db.getAllSync<{ runId: string; state: string }>(
        `SELECT run_id AS runId, state FROM cloud_files LEFT JOIN runs ON runs.id = run_id
         WHERE backup_id = ? AND state IN ('waiting', 'removing', 'renamed')
         ORDER BY state <> 'removing', started_at DESC LIMIT 1`,
        [id],
      )[0];
      if (!file) return null;
      return { runId: file.runId, task: file.state === 'removing' ? 'remove' : file.state === 'renamed' ? 'replace' : 'upload' };
    },

    replaceCloudFile: (id, runId, at) =>
      db.runSync(`${REPLACE} WHERE backup_id = ? AND run_id = ? AND state <> 'removing'`, [at, id, runId]),

    noteReplaced: (id, runId) =>
      db.runSync("UPDATE cloud_files SET state = 'waiting' WHERE backup_id = ? AND run_id = ? AND state = 'renamed'", [id, runId]),

    cloudRemovals: (id) =>
      db.getAllSync<{ runId: string }>("SELECT run_id AS runId FROM cloud_files WHERE backup_id = ? AND state = 'removing'", [id])
        .map(({ runId }) => runId),

    saveCloudFile(id, runId, state, at) {
      db.withTransactionSync(() => {
        db.runSync("UPDATE cloud_files SET state = ? WHERE backup_id = ? AND run_id = ? AND state = 'waiting'", [
          state === 'uploaded' ? 'uploaded' : 'too_large', id, runId,
        ]);
        if (at !== null) db.runSync('UPDATE cloud_backups SET last_at = ? WHERE id = ?', [at, id]);
      });
    },

    forgetCloudFile: (id, runId) => db.runSync('DELETE FROM cloud_files WHERE backup_id = ? AND run_id = ?', [id, runId]),
    clearCloudFiles: (id) => db.runSync('DELETE FROM cloud_files WHERE backup_id = ?', [id]),

    cloudCounts(id) {
      const count = (...states: string[]) => db.getAllSync<{ n: number; since: number | null }>(
        `SELECT COUNT(*) AS n, MIN(since) AS since FROM cloud_files WHERE backup_id = ? AND state IN (${states.map(() => '?').join(', ')})`,
        [id, ...states])[0]!;
      const waiting = count('waiting', 'renamed');
      const unknown = db.getAllSync<{ n: number }>(
        `SELECT COUNT(*) AS n FROM runs WHERE ${VISIBLE} AND id NOT IN (SELECT run_id FROM cloud_files WHERE backup_id = ?)`, [id])[0]!;
      return { waiting: waiting.n + unknown.n, waitingSince: waiting.since, tooLarge: count('too_large').n };
    },
  };
}
