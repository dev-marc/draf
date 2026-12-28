import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { analyzeNext, changeActivityType, openActivity } from '../../src/core/activity';
import { ACTIVITY_TYPES } from '../../src/core/activityType';
import { createSqlRunStore } from '../../src/data/sqlRunStore';
import { fixAt, newRun, T0 } from '../support/fixtures';
import { openDb, type TestDb } from '../support/nodeSqlite';

let db: TestDb;
let store: ReturnType<typeof createSqlRunStore>;
beforeEach(() => {
  db = openDb(':memory:');
  store = createSqlRunStore(db);
});
afterEach(() => db.close());

const NOW = T0 + 86_400_000;
/** Ten minutes at 18 km/h, with one minute at 54 km/h downhill. */
function addRide(id = 'ride') {
  store.createRun(newRun({ id, type: 'road' }));
  let metres = 0;
  for (let s = 0; s <= 600; s++) {
    store.appendFix(id, 0, fixAt(s * 1000, metres));
    metres += s >= 300 && s < 360 ? 15 : 5;
  }
  store.finish(id, T0 + 600_000, { elapsedMs: 600_000, distanceM: 999, pointCount: 601 });
  while (analyzeNext(store));
}
const points = () => ['fixes', 'segments'].map((table) => db.getAllSync(`SELECT * FROM ${table}`, []));
const rows = () => db.getAllSync('SELECT * FROM runs', []);

describe('changing the type', () => {
  it('calculates again with the limits of the new type, and back gives the same figures', () => {
    addRide();
    const [run, before] = [openActivity(store, 'ride')!, points()];
    const ride = changeActivityType(store, 'ride', 'cycling', NOW);
    // 540 seconds of 5 m and 60 of 15 m.
    expect(ride.run.distanceM).toBeCloseTo(3600, -1);
    expect(run.run.distanceM).toBeLessThan(ride.run.distanceM - 300);
    expect(ride.run.distanceM).toBe(ride.analysis!.distanceM);
    expect([store.listFinished()[0], openActivity(store, 'ride')]).toEqual([ride.run, ride]);
    expect(changeActivityType(store, 'ride', 'road', NOW + 1)).toEqual(run);
    expect(store.listFinished()).toEqual([run.run]);
    expect(points()).toEqual(before);
  });

  it('changes nothing when it cannot be stored', () => {
    addRide();
    const before = rows();
    db.execSync("CREATE TRIGGER full BEFORE UPDATE ON runs BEGIN SELECT RAISE(ABORT, 'disk full'); END");
    expect(() => changeActivityType(store, 'ride', 'cycling', NOW)).toThrow('disk full');
    expect(rows()).toEqual(before);
    expect(() => changeActivityType(store, 'nope', 'cycling', NOW)).toThrow();
  });

  it('keeps the old type when the figures cannot be stored', () => {
    addRide();
    const before = rows();
    db.execSync("CREATE TRIGGER full BEFORE UPDATE OF distance_m ON runs BEGIN SELECT RAISE(ABORT, 'disk full'); END");
    expect(() => changeActivityType(store, 'ride', 'cycling', NOW)).toThrow('disk full');
    expect(rows()).toEqual(before);
  });

  it('works without GPS points, keeps the chosen name, and does not need a new export', () => {
    store.createRun(newRun({ id: 'empty' }));
    store.finish('empty', T0 + 1000, { elapsedMs: 1000, distanceM: 0, pointCount: 0 });
    store.renameRun('empty', 'Mine', T0);
    store.confirmBackup(['empty'], T0);
    expect(changeActivityType(store, 'empty', 'walking', NOW)).toMatchObject({ failed: false, analysis: null });
    expect(store.listFinished()[0]).toMatchObject({ type: 'walking', name: 'Mine' });
    expect(store.backupState().missing).toBe(0);
  });
});

it('remembers the last used type, also after a restart, and starts with road running', () => {
  expect(store.lastType()).toBe('road');
  for (const type of [...ACTIVITY_TYPES].reverse()) {
    store.setLastType(type);
    expect(createSqlRunStore(db).lastType()).toBe(type);
  }
  addRide();
  changeActivityType(store, 'ride', 'cycling', NOW);
  expect(store.lastType()).toBe('road');
});

it('updates a database of version 1.2: everything is road running, with the same figures and points', () => {
  addRide();
  store.renameRun('ride', 'Hills', T0);
  store.createRun(newRun({ id: 'open', startedAt: T0 + 700_000 }));
  store.appendFix('open', 0, fixAt(701_000, 0));
  const [list, data, unfinished] = [store.listFinished(), points(), store.loadUnfinished()];
  db.execSync('ALTER TABLE runs DROP COLUMN type; PRAGMA user_version = 7');
  store = createSqlRunStore(db);
  expect(list[0]!.type).toBe('road');
  expect([store.listFinished(), points(), store.loadUnfinished()]).toEqual([list, data, unfinished]);
  expect(unfinished!.run.type).toBe('road');
});
