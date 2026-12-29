import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { analyzeNext, openActivity } from '../../src/core/activity';
import * as runAnalysis from '../../src/core/runAnalysis';
import { createSqlRunStore } from '../../src/data/sqlRunStore';
import { DROP_GEAR, DROP_LABELS, fixAt, newRun, SHARES_TABLE, T0 } from '../support/fixtures';
import { openDb, type TestDb } from '../support/nodeSqlite';

const HOUR = 3_600_000;
let db: TestDb;
let store: ReturnType<typeof createSqlRunStore>;
beforeEach(() => {
  db = openDb(':memory:');
  store = createSqlRunStore(db);
});
afterEach(() => {
  vi.restoreAllMocks();
  db.close();
});

const LIVE = 999;
/** A finished run of 300 m in 100 s. */
function addRun(id: string, hour = 0, points = 101) {
  store.createRun(newRun({ id, startedAt: T0 + hour * HOUR }));
  for (let i = 0; i < points; i++) store.appendFix(id, 0, fixAt(hour * HOUR + i * 1000, i * 3));
  store.finish(id, T0 + hour * HOUR + 100_000, { elapsedMs: 100_000, distanceM: LIVE, pointCount: points });
}
const distance = (id: string) => store.loadRun(id)!.run.distanceM;
const fixes = () => db.getAllSync('SELECT * FROM fixes ORDER BY run_id, t', []);
const blockUpdates = () => db.execSync(
  "CREATE TRIGGER full BEFORE UPDATE ON runs BEGIN SELECT RAISE(ABORT, 'disk full'); END");

describe('opening an activity', () => {
  it('saves the analysed distance and moving time, so that the list shows the same, and never changes the points', () => {
    addRun('run-1');
    const before = fixes();
    const { run, analysis, failed } = openActivity(store, 'run-1')!;
    expect(failed).toBe(false);
    expect(analysis!.distanceM).toBeCloseTo(300, 0);
    expect(run.distanceM).toBe(analysis!.distanceM);
    expect(analysis!.movingS).toBeCloseTo(100, 0);
    expect(run.movingS).toBe(analysis!.movingS);
    expect(store.listFinished()[0]).toEqual(run);
    expect(fixes()).toEqual(before);
  });

  it('keeps the live distance on both when the new one cannot be saved', () => {
    addRun('run-1');
    blockUpdates();
    const { run, analysis } = openActivity(store, 'run-1')!;
    expect(analysis).not.toBeNull();
    expect([run.distanceM, distance('run-1')]).toEqual([LIVE, LIVE]);
    expect([run.movingS, store.listFinished()[0]!.movingS]).toEqual([null, null]);
  });

  it('leaves standing still out of the moving time, but not out of the total time', () => {
    store.createRun(newRun());
    // 100 s of running, 200 s at a traffic light, and 100 s of running.
    for (let i = 0; i <= 400; i++) store.appendFix('run-1', 0, fixAt(i * 1000, Math.min(i, 100) * 3 + Math.max(0, i - 300) * 3));
    store.finish('run-1', T0 + 400_000, { elapsedMs: 400_000, distanceM: LIVE, pointCount: 401 });
    while (analyzeNext(store));
    const [run] = store.listFinished();
    expect(run!.elapsedMs).toBe(400_000);
    expect(Math.abs(run!.movingS! - 200)).toBeLessThan(15);
  });

  it('keeps the live distance when the analysis fails', () => {
    addRun('run-1');
    vi.spyOn(runAnalysis, 'analyzeRun').mockImplementation(() => { throw new Error('bug'); });
    expect(openActivity(store, 'run-1')).toMatchObject({ failed: true, analysis: null, run: { distanceM: LIVE, movingS: null } });
    expect(distance('run-1')).toBe(LIVE);
  });

  it('has no analysis for a run without points', () => {
    addRun('run-1', 0, 0);
    expect(openActivity(store, 'run-1')).toMatchObject({ failed: false, analysis: null });
    expect(openActivity(store, 'nope')).toBeNull();
  });
});

describe('analysing the runs that were not analysed yet', () => {
  it('does one at a time, the newest first, and each only once', () => {
    addRun('old', 0);
    addRun('new', 1);
    expect(analyzeNext(store)).toBe(true);
    expect([distance('new') < LIVE, distance('old')]).toEqual([true, LIVE]);
    expect([analyzeNext(store), analyzeNext(store)]).toEqual([true, false]);
    expect(distance('old')).toBeCloseTo(300, 0);
  });

  it('leaves a run alone that is still being recorded', () => {
    store.createRun(newRun());
    store.appendFix('run-1', 0, fixAt(0, 0));
    expect(analyzeNext(store)).toBe(false);
    store.saveAnalysis('run-1', { distanceM: 5, movingS: 5 });
    expect(store.loadRun('run-1')!.run).toMatchObject({ distanceM: 0, movingS: null });
  });

  it('goes on after a run that fails, and does not try it again', () => {
    addRun('good', 0);
    addRun('bad', 1);
    const { analyzeRun } = runAnalysis;
    const spy = vi.spyOn(runAnalysis, 'analyzeRun').mockImplementation((data) => {
      if (data.run.id === 'bad') throw new Error('bug');
      return analyzeRun(data);
    });
    while (analyzeNext(store));
    expect(spy).toHaveBeenCalledTimes(2);
    expect([distance('good') < LIVE, distance('bad')]).toEqual([true, LIVE]);
  });

  it('tries again after the app was closed halfway, and does the other runs first', () => {
    addRun('old', 0);
    addRun('new', 1);
    store.startAnalysis('new');
    store = createSqlRunStore(db);
    expect(store.nextUnanalyzed()).toBe('old');
    while (analyzeNext(store));
    expect(store.listFinished().map(({ movingS }) => Math.round(movingS!))).toEqual([100, 100]);
  });

  it('stops after three attempts, so that a crash does not come back at every start', () => {
    addRun('run-1');
    const starts: (string | null)[] = [];
    for (let i = 0; i < 4; i++) {
      const next = store.nextUnanalyzed();
      starts.push(next);
      if (next) store.startAnalysis(next);
      store = createSqlRunStore(db);
    }
    expect(starts).toEqual(['run-1', 'run-1', 'run-1', null]);
    // Opening the run still gives it its figures.
    openActivity(store, 'run-1');
    expect(store.listFinished()[0]!.movingS).toBeCloseTo(100, 0);
  });

  it('counts the attempt before the analysis begins', () => {
    addRun('run-1');
    let attempts: unknown;
    vi.spyOn(runAnalysis, 'analyzeRun').mockImplementation(() => {
      attempts = db.getAllSync('SELECT analyzed FROM runs', []);
      return null;
    });
    analyzeNext(store);
    expect(attempts).toEqual([{ analyzed: -1 }]);
    expect(store.nextUnanalyzed()).toBeNull();
  });

  it('tries again when the figures could not be saved', () => {
    addRun('run-1');
    db.execSync("CREATE TRIGGER full BEFORE UPDATE OF moving_s ON runs BEGIN SELECT RAISE(ABORT, 'disk full'); END");
    expect(() => analyzeNext(store)).toThrow('analysis_not_saved');
    db.execSync('DROP TRIGGER full');
    expect(analyzeNext(store)).toBe(true);
    expect(store.listFinished()[0]!.movingS).toBeCloseTo(100, 0);
  });

  it('stops when the storage fails', () => {
    addRun('run-1');
    blockUpdates();
    expect(() => analyzeNext(store)).toThrow('disk full');
  });
});

it('updates a database of version 1.1 and keeps its runs, points and settings', () => {
  addRun('run-1');
  store.setAlwaysShowsMap(true);
  const before = [store.loadRun('run-1'), fixes()];
  db.execSync(DROP_GEAR);
  db.execSync('ALTER TABLE runs DROP COLUMN type; ALTER TABLE runs DROP COLUMN description; ALTER TABLE runs DROP COLUMN moving_s; ALTER TABLE runs DROP COLUMN name; DROP TABLE cloud_files; DROP TABLE cloud_backups; DROP TABLE trim_extras; ALTER TABLE runs DROP COLUMN analyzed; PRAGMA user_version = 2; ' + DROP_LABELS);
  store = createSqlRunStore(db);
  expect([store.loadRun('run-1'), fixes()]).toEqual(before);
  expect(store.alwaysShowsMap()).toBe(true);
  expect(store.nextUnanalyzed()).toBe('run-1');
});

it('updates a database of version 1.2.0: every run gets its moving time, and nothing else changes', () => {
  addRun('run-1', 0);
  addRun('empty', 1, 0);
  while (analyzeNext(store));
  store.setAlwaysShowsMap(true);
  store.addCloudBackup({ id: 'cloud-1', accessKey: 'access', role: 'current' });
  store.noteWaiting('cloud-1', T0);
  const others = () => ['settings', 'segments', 'cloud_backups', 'cloud_files'].map((table) => db.getAllSync(`SELECT * FROM ${table}`, []));
  const [before, points, rest] = [store.listFinished(), fixes(), others()];
  db.execSync(DROP_GEAR);
  db.execSync(`${SHARES_TABLE}; ALTER TABLE runs DROP COLUMN type; ALTER TABLE runs DROP COLUMN description; ALTER TABLE runs DROP COLUMN moving_s; PRAGMA user_version = 6; ${DROP_LABELS}`);
  store = createSqlRunStore(db);
  expect(store.listFinished()).toEqual(before.map((run) => ({ ...run, movingS: null })));
  while (analyzeNext(store));
  expect(store.listFinished()).toEqual(before);
  expect(before.map(({ movingS }) => movingS === null)).toEqual([true, false]);
  expect(fixes()).toEqual(points);
  expect(rest.every((rows) => rows.length > 0)).toBe(true);
  expect(others()).toEqual(rest);
});

it('updates a database of version 1.3.8: the links are gone, and nothing else changes', () => {
  addRun('run-1');
  addRun('run-2', 1);
  while (analyzeNext(store));
  store.saveTrimExtra('run-1', { start: 0.25, finish: 0.75 });
  store.setSharesPart('name', false);
  store.addCloudBackup({ id: 'cloud-1', accessKey: 'access', role: 'current' });
  store.noteWaiting('cloud-1', T0);
  const names = () => db.getAllSync<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name", []).map(({ name }) => name);
  const now = names();
  const all = () => now.map((table) => db.getAllSync(`SELECT * FROM ${table}`, []));
  const before = all();
  db.execSync(DROP_GEAR);
  db.execSync(`${SHARES_TABLE}; INSERT INTO shares VALUES ('share-1', 'run-1', 'active', 'key', 'code', ${T0}, ${T0 + 1}); PRAGMA user_version = 9; ${DROP_LABELS}`);
  store = createSqlRunStore(db);
  expect(names()).toEqual(now);
  expect(now).not.toContain('shares');
  expect(all()).toEqual(before);
});

it('shows the map only after the runner chose that', () => {
  expect(store.alwaysShowsMap()).toBe(false);
  store.setAlwaysShowsMap(true);
  expect(store.alwaysShowsMap()).toBe(true);
  store.setAlwaysShowsMap(false);
  expect(store.alwaysShowsMap()).toBe(false);
});
