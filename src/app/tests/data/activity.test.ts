import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { analyzeNext, openActivity } from '../../src/core/activity';
import * as runAnalysis from '../../src/core/runAnalysis';
import { createSqlRunStore } from '../../src/data/sqlRunStore';
import { fixAt, newRun, T0 } from '../support/fixtures';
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

  it('marks a run before it is analysed, so that a crash does not come back at every start', () => {
    addRun('run-1');
    let next: string | null | undefined;
    vi.spyOn(runAnalysis, 'analyzeRun').mockImplementation(() => {
      next = store.nextUnanalyzed();
      return null;
    });
    analyzeNext(store);
    expect(next).toBeNull();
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
  db.execSync('ALTER TABLE runs DROP COLUMN moving_s; ALTER TABLE runs DROP COLUMN name; DROP TABLE cloud_files; DROP TABLE cloud_backups; DROP TABLE shares; DROP TABLE trim_extras; ALTER TABLE runs DROP COLUMN analyzed; PRAGMA user_version = 2');
  store = createSqlRunStore(db);
  expect([store.loadRun('run-1'), fixes()]).toEqual(before);
  expect(store.alwaysShowsMap()).toBe(true);
  expect(store.nextUnanalyzed()).toBe('run-1');
});

it('updates a database of version 1.2.0: every run gets its moving time, and nothing else changes', () => {
  addRun('run-1', 0);
  addRun('empty', 1, 0);
  while (analyzeNext(store));
  const [before, points] = [store.listFinished(), fixes()];
  db.execSync('ALTER TABLE runs DROP COLUMN moving_s; PRAGMA user_version = 6');
  store = createSqlRunStore(db);
  expect(store.listFinished()).toEqual(before.map((run) => ({ ...run, movingS: null })));
  while (analyzeNext(store));
  expect(store.listFinished()).toEqual(before);
  expect(before.map(({ movingS }) => movingS === null)).toEqual([true, false]);
  expect(fixes()).toEqual(points);
});

it('shows the map only after the runner chose that', () => {
  expect(store.alwaysShowsMap()).toBe(false);
  store.setAlwaysShowsMap(true);
  expect(store.alwaysShowsMap()).toBe(true);
  store.setAlwaysShowsMap(false);
  expect(store.alwaysShowsMap()).toBe(false);
});
