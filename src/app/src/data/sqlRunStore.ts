import { ACTIVITY_TYPES, FIRST_TYPE, type ActivityType } from '../core/activityType';
import { sortGear, type Gear, type GearInfo } from '../core/gear';
import { FIRST_STYLE, IMAGE_STYLES, type ImageStyle } from '../core/imageStyle';
import { labelKey, sortLabels } from '../core/labels';
import type {
  ActivityStore, BackupStore, CloudBackup, CloudStore, GearStore, ImageStore, LabelStore, Language, OnboardingStore, RunStore, SettingsStore, ShareStore,
} from '../core/ports';
import type { Unit } from '../core/statistics';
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
  // The gear of a restore that is not complete yet waits in its own table. For the kinds, see core/gear.ts.
  `CREATE TABLE gear(
     id TEXT PRIMARY KEY, kind TEXT NOT NULL, name TEXT, start_km INTEGER NOT NULL, hidden INTEGER NOT NULL, changed_at INTEGER NOT NULL);
   CREATE TABLE restoring_gear(
     id TEXT PRIMARY KEY, kind TEXT NOT NULL, name TEXT, start_km INTEGER NOT NULL, hidden INTEGER NOT NULL, changed_at INTEGER NOT NULL);
   ALTER TABLE runs ADD COLUMN gear_id TEXT;
   CREATE INDEX runs_by_gear ON runs(gear_id);`,
  // Names of files. Those of a restore that is not complete yet wait in their own table, because their run can already be on the phone.
  `CREATE TABLE run_images(file TEXT PRIMARY KEY, run_id TEXT NOT NULL, position INTEGER NOT NULL);
   CREATE INDEX run_images_by_run ON run_images(run_id);
   CREATE TABLE restoring_images(file TEXT PRIMARY KEY, run_id TEXT NOT NULL, position INTEGER NOT NULL);`,
];

/** Settings only hold numbers. Never change one. */
const LANGUAGES: Record<Language, number> = { en: 1, nl: 2 };
/** 3 was a style of 1.4.1 that is gone. Phones can still have it, so never use it again. */
const STYLES: Record<ImageStyle, number> = { map: 1, poster: 2, echo: 4, photo: 5 };
const TYPES: Record<ActivityType, number> = { road: 1, trail: 2, walking: 3, cycling: 4, mountainbiking: 5, bootcamp: 6, swimming: 7, other: 8 };

const STATISTICS_UNITS: Record<Unit, number> = { month: 1, week: 2 };

const VISIBLE = "status = 'finished' AND id NOT IN (SELECT run_id FROM restoring)";

/** Keeps the time since when it was already waiting. */
const REPLACE = `UPDATE cloud_files
  SET since = CASE WHEN state IN ('waiting', 'renamed') THEN since ELSE ? END, state = 'renamed'`;

/** Of analysing a run: Android can close the app halfway, but a run that makes the app crash must not do that at every start. */
const MAX_ATTEMPTS = 3;

/** Eight values per fix; SQLite accepts at least 999 per statement. */
const FIXES_PER_INSERT = 100;

/** Deleting more hidden runs than this at the start would keep the screen empty. */
const MAX_DISCARDED_AT_START = 100;

const MB = 1024 * 1024;
/** Less room than this is not worth it, and copying more data than this keeps the screen waiting. */
const MIN_SHRUNK = 10 * MB;
const MAX_COPIED = 200 * MB;

const RUN_COLUMNS = `id, status, type, started_at AS startedAt, ended_at AS endedAt,
  utc_offset_min AS utcOffsetMin, time_zone AS timeZone, elapsed_ms AS elapsedMs,
  distance_m AS distanceM, moving_s AS movingS, point_count AS pointCount, name, description, gear_id AS gearId`;

const GEAR_COLUMNS = 'id, kind, name, start_km AS startKm, hidden, changed_at AS changedAt';
type GearRow = Omit<Gear, 'isHidden'> & { hidden: number };
const toGear = ({ hidden, ...gear }: GearRow): Gear => ({ ...gear, isHidden: hidden === 1 });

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
): RunStore & BackupStore & ActivityStore & OnboardingStore & ShareStore & SettingsStore & CloudStore & LabelStore & GearStore & ImageStore {
  migrate(db);

  function openSegment(runId: string, seq: number, at: number): void {
    db.runSync('INSERT INTO segments(run_id, seq, started_at) VALUES (?, ?, ?)', [runId, seq, at]);
  }

  function selectRuns(where: string, params: SqlParams): RunSummary[] {
    const runs = db.getAllSync<Omit<RunSummary, 'labels' | 'gear'> & { gearId: string | null }>(`SELECT ${RUN_COLUMNS} FROM runs WHERE ${where}`, params);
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
    const gear = new Map(runs.every(({ gearId }) => gearId === null) ? []
      : db.getAllSync<GearRow>(`SELECT ${GEAR_COLUMNS} FROM gear`, []).map((row) => [row.id, toGear(row)]));
    return runs.map(({ gearId, ...run }) => ({ ...run, labels: sortLabels(byRun.get(run.id) ?? []), gear: gear.get(gearId ?? '') ?? null }));
  }

  /** Also when it is waiting, as in editRun. */
  function replaceRunsWith(gearId: string, at: number): void {
    db.runSync(`${REPLACE} WHERE run_id IN (SELECT id FROM runs WHERE gear_id = ?) AND state <> 'removing'`, [at, gearId]);
  }

  function saveRunLabels(runId: string, labels: readonly string[]): void {
    for (const label of labels) db.runSync('INSERT INTO run_labels(run_id, key, label) VALUES (?, ?, ?)', [runId, labelKey(label), label]);
  }

  function addLabel(label: string): void {
    db.runSync('INSERT INTO labels(key, label) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET hidden = 0', [labelKey(label), label]);
  }

  const imagesOf = (runId: string): string[] =>
    db.getAllSync<{ file: string }>('SELECT file FROM run_images WHERE run_id = ? ORDER BY position', [runId]).map(({ file }) => file);

  /** Inside a transaction. */
  function saveImages(runId: string, files: readonly string[]): void {
    const before = new Set(imagesOf(runId));
    db.runSync('DELETE FROM run_images WHERE run_id = ?', [runId]);
    files.forEach((file, i) => db.runSync('INSERT INTO run_images(file, run_id, position) VALUES (?, ?, ?)', [file, runId, i]));
    if (files.some((file) => !before.has(file))) db.runSync('UPDATE runs SET backed_up = 0 WHERE id = ?', [runId]);
  }

  function requireFinished(id: string): void {
    if (selectRuns(`${VISIBLE} AND id = ?`, [id]).length === 0) throw new Error('run_not_found');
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
    if (db.getAllSync('SELECT run_id FROM restoring UNION ALL SELECT run_id FROM restoring_images LIMIT 1', []).length === 0) return;
    db.withTransactionSync(() => {
      db.execSync(`DELETE FROM fixes WHERE run_id IN (SELECT run_id FROM restoring);
        DELETE FROM segments WHERE run_id IN (SELECT run_id FROM restoring);
        DELETE FROM run_labels WHERE run_id IN (SELECT run_id FROM restoring);
        DELETE FROM runs WHERE id IN (SELECT run_id FROM restoring);
        DELETE FROM restoring_gear;
        DELETE FROM restoring_images;
        DELETE FROM restoring;`);
    });
  }

  const pragma = (name: 'freelist_count' | 'page_count' | 'page_size'): number =>
    Object.values(db.getAllSync<Record<string, number>>(`PRAGMA ${name}`, [])[0] ?? {})[0] ?? 0;
  const reusableSpace = (): number => pragma('freelist_count') * pragma('page_size');

  function forgetCloudBackup(id: string): void {
    db.runSync('DELETE FROM cloud_files WHERE backup_id = ?', [id]);
    db.runSync('DELETE FROM cloud_backups WHERE id = ?', [id]);
  }

  try {
    // Left behind when the app was closed during a restore. A large import is left to discardNext.
    if (db.getAllSync('SELECT run_id FROM restoring', []).length <= MAX_DISCARDED_AT_START) discardRestored();
  } catch {
    // Still hidden: recording must also work when the storage is full.
  }

  return {
    createRun(run) {
      db.withTransactionSync(() => {
        db.runSync(
          `INSERT INTO runs(id, status, type, started_at, utc_offset_min, time_zone, gear_id)
           VALUES (?, 'recording', ?, ?, ?, ?, ?)`,
          [run.id, run.type, run.startedAt, run.utcOffsetMin, run.timeZone, run.gear?.id ?? null],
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
        db.runSync('DELETE FROM run_images WHERE run_id = ?', [id]);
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

    editRun(id, { type, name, description, labels, gear }, figures, at, made = [], images) {
      db.withTransactionSync(() => {
        requireFinished(id);
        db.runSync('UPDATE runs SET type = ?, name = ?, description = ?, gear_id = ? WHERE id = ?', [type, name, description, gear?.id ?? null, id]);
        made.forEach(addLabel);
        db.runSync('DELETE FROM run_labels WHERE run_id = ?', [id]);
        saveRunLabels(id, labels);
        if (figures) {
          db.runSync('UPDATE runs SET distance_m = ?, moving_s = ?, analyzed = 1 WHERE id = ?', [figures.distanceM, figures.movingS, id]);
        }
        if (images) saveImages(id, images);
        // Also when it is waiting: its upload, with the old data, can be under way.
        db.runSync(`${REPLACE} WHERE run_id = ? AND state <> 'removing'`, [at, id]);
      });
    },

    trimRun(id, { segment, endedAt, lastT }, { elapsedMs, distanceM, movingS, pointCount }, at) {
      db.withTransactionSync(() => {
        requireFinished(id);
        db.runSync('DELETE FROM fixes WHERE run_id = ? AND (segment > ? OR (segment = ? AND t > ?))', [id, segment, segment, lastT ?? Number.MIN_SAFE_INTEGER]);
        db.runSync('DELETE FROM segments WHERE run_id = ? AND seq > ?', [id, segment]);
        db.runSync('UPDATE segments SET ended_at = ? WHERE run_id = ? AND seq = ?', [endedAt, id, segment]);
        db.runSync(
          `UPDATE runs SET ended_at = ?, elapsed_ms = ?, distance_m = ?, moving_s = ?, point_count = ?, analyzed = 1, backed_up = 0 WHERE id = ?`,
          [endedAt, elapsedMs, distanceM, movingS, pointCount, id],
        );
        // Also when it is waiting, as in editRun.
        db.runSync(`${REPLACE} WHERE run_id = ? AND state <> 'removing'`, [at, id]);
      });
    },

    imagesOf,
    allImages: () => db.getAllSync<{ file: string }>('SELECT file FROM run_images', []).map(({ file }) => file),
    saveImages: (id, files) =>
      db.withTransactionSync(() => {
        requireFinished(id);
        saveImages(id, files);
      }),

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

    listGear() {
      const rows = db.getAllSync<GearRow & Pick<GearInfo, 'count' | 'distanceM'>>(
        `SELECT ${GEAR_COLUMNS}, COALESCE(n, 0) AS count, COALESCE(sum, 0) AS distanceM FROM gear
         LEFT JOIN (SELECT gear_id, COUNT(*) AS n, SUM(distance_m) AS sum FROM runs WHERE ${VISIBLE} GROUP BY gear_id) ON gear_id = id`, []);
      return sortGear(rows.map(({ count, distanceM, ...row }) => ({ ...toGear(row), count, distanceM })));
    },

    lastGear(type) {
      const gear = selectRuns(`${VISIBLE} AND type = ? ORDER BY started_at DESC LIMIT 1`, [type])[0]?.gear;
      return gear && !gear.isHidden ? gear : null;
    },

    saveGear({ id, kind, name, startKm }, at) {
      db.withTransactionSync(() => {
        db.runSync(
          `INSERT INTO gear(id, kind, name, start_km, hidden, changed_at) VALUES (?, ?, ?, ?, 0, ?)
           ON CONFLICT(id) DO UPDATE SET kind = excluded.kind, name = excluded.name, start_km = excluded.start_km,
             changed_at = MAX(excluded.changed_at, changed_at + 1)`, [id, kind, name, startKm, at],
        );
        replaceRunsWith(id, at);
      });
      return toGear(db.getAllSync<GearRow>(`SELECT ${GEAR_COLUMNS} FROM gear WHERE id = ?`, [id])[0]!);
    },

    setGearHidden(id, isHidden, at) {
      db.withTransactionSync(() => {
        db.runSync('UPDATE gear SET hidden = ?, changed_at = MAX(?, changed_at + 1) WHERE id = ?', [isHidden ? 1 : 0, at, id]);
        replaceRunsWith(id, at);
      });
    },

    deleteGear(id, at) {
      db.withTransactionSync(() => {
        replaceRunsWith(id, at);
        db.runSync('UPDATE runs SET gear_id = NULL WHERE gear_id = ?', [id]);
        db.runSync('DELETE FROM gear WHERE id = ?', [id]);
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
    imageStyle() {
      const value = setting('image_style');
      return IMAGE_STYLES.find((style) => STYLES[style] === value) ?? FIRST_STYLE;
    },
    setImageStyle: (style) => saveSetting('image_style', STYLES[style]),
    statisticsUnit: () => (setting('statistics_unit') === STATISTICS_UNITS.month ? 'month' : 'week'),
    setStatisticsUnit: (unit) => saveSetting('statistics_unit', STATISTICS_UNITS[unit]),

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

    addRestored({ run, segments }, isInExport = true, figures) {
      db.withTransactionSync(() => {
        db.runSync('INSERT INTO restoring(run_id) VALUES (?)', [run.id]);
        db.runSync(
          `INSERT INTO runs(id, status, type, started_at, ended_at, utc_offset_min, time_zone, elapsed_ms,
             distance_m, point_count, name, description, gear_id, backed_up, moving_s, analyzed)
           VALUES (?, 'finished', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [run.id, run.type, run.startedAt, run.endedAt, run.utcOffsetMin, run.timeZone, run.elapsedMs,
            figures?.distanceM ?? run.distanceM, run.pointCount, run.name, run.description, run.gear?.id ?? null, isInExport ? 1 : 0,
            figures?.movingS ?? null, figures ? 1 : 0],
        );
        saveRunLabels(run.id, run.labels);
        if (run.gear) {
          const { id, kind, name, startKm, isHidden, changedAt } = run.gear;
          db.runSync(
            `INSERT INTO restoring_gear(id, kind, name, start_km, hidden, changed_at) VALUES (?, ?, ?, ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET kind = excluded.kind, name = excluded.name, start_km = excluded.start_km,
               hidden = excluded.hidden, changed_at = excluded.changed_at WHERE excluded.changed_at > changed_at`,
            [id, kind, name, startKm, isHidden ? 1 : 0, changedAt],
          );
        }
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

    addRestoredImages: (runId, files) =>
      db.withTransactionSync(() => {
        files.forEach((file, i) => db.runSync('INSERT INTO restoring_images(file, run_id, position) VALUES (?, ?, ?)', [file, runId, i]));
      }),

    commitRestored() {
      db.withTransactionSync(() => {
        // One that is hidden stays hidden.
        db.runSync(
          `INSERT INTO labels(key, label) SELECT key, MIN(label) FROM run_labels
           WHERE run_id IN (SELECT run_id FROM restoring) GROUP BY key ON CONFLICT(key) DO NOTHING`, []);
        // What is on the phone stays as it is there.
        db.execSync(`INSERT OR IGNORE INTO gear SELECT * FROM restoring_gear;
          DELETE FROM restoring_gear;
          INSERT INTO run_images(file, run_id, position) SELECT file, run_id, position FROM restoring_images
            WHERE run_id IN (SELECT id FROM runs) AND run_id NOT IN (SELECT run_id FROM run_images);
          DELETE FROM restoring_images;
          DELETE FROM restoring;`);
      });
    },

    discardRestored,

    shrink() {
      const free = reusableSpace();
      if (free < MIN_SHRUNK || pragma('page_count') * pragma('page_size') - free > MAX_COPIED) return;
      // Makes the file again without the free pages. The second line also empties the journal.
      db.execSync('VACUUM');
      db.getAllSync('PRAGMA wal_checkpoint(TRUNCATE)', []);
    },

    reusableSpace,

    discardNext() {
      const [next] = db.getAllSync<{ id: string }>('SELECT run_id AS id FROM restoring LIMIT 1', []);
      if (!next) {
        // Images can also wait for a run that was on the phone already.
        discardRestored();
        return false;
      }
      db.withTransactionSync(() => {
        for (const table of ['fixes', 'segments', 'run_labels', 'restoring_images', 'restoring']) db.runSync(`DELETE FROM ${table} WHERE run_id = ?`, [next.id]);
        db.runSync('DELETE FROM runs WHERE id = ?', [next.id]);
        if (db.getAllSync('SELECT run_id FROM restoring LIMIT 1', []).length === 0) db.runSync('DELETE FROM restoring_gear', []);
      });
      return true;
    },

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
