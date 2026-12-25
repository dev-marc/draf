import { afterEach, beforeEach, expect, it } from 'vitest';
import { analyzeNext } from '../../src/core/activity';
import { openBackup, restoreBackup, writeBackup } from '../../src/core/backup';
import { createSqlRunStore } from '../../src/data/sqlRunStore';
import { FakeZip } from '../support/fakeZip';
import { fixAt, newRun, T0 } from '../support/fixtures';
import { openDb, type TestDb } from '../support/nodeSqlite';

const HOUR = 3_600_000;
let db: TestDb;
let store: ReturnType<typeof createSqlRunStore>;
beforeEach(() => {
  db = openDb(':memory:');
  store = createSqlRunStore(db);
});
afterEach(() => db.close());

/** A finished run with a pause. */
function addRun(n: number, points = 20) {
  const id = `run-${n}`;
  const at = T0 + n * HOUR;
  store.createRun(newRun({ id, startedAt: at }));
  for (let i = 0; i < points; i++) store.appendFix(id, 0, fixAt(n * HOUR + i * 1000, i * 3));
  store.pause(id, at + 30_000);
  store.resume(id, 1, at + 40_000);
  if (points > 0) store.appendFix(id, 1, fixAt(n * HOUR + 41_000, 90));
  store.finish(id, at + 50_000, { elapsedMs: 40_000, distanceM: 90, pointCount: points && points + 1 });
}
const ids = () => store.listFinished().map((run) => run.id);
const tables = () => ['runs', 'segments', 'fixes'].map((table) =>
  db.getAllSync(`SELECT * FROM ${table} ORDER BY 1, 2, 3`, []));
const left = (id: string) => [
  db.getAllSync('SELECT 1 FROM runs WHERE id = ?', [id]).length,
  db.getAllSync('SELECT 1 FROM segments WHERE run_id = ?', [id]).length,
  db.getAllSync('SELECT 1 FROM fixes WHERE run_id = ?', [id]).length,
];
const backup = async () => {
  const zip = new FakeZip();
  return { zip, ids: await writeBackup(store, zip, (run) => run.id, () => {}) };
};

it.each([['with', 20], ['without', 0]])('leaves nothing of a run %s points, and does not touch the others', (_, points) => {
  addRun(1);
  const before = tables();
  addRun(2, points);
  store.deleteRun('run-2');
  expect(left('run-2')).toEqual([0, 0, 0]);
  expect(tables()).toEqual(before);
});

it.each(['runs', 'segments', 'fixes'])('deletes nothing when deleting from %s fails, and can try again', (table) => {
  addRun(1);
  const before = tables();
  db.execSync(`CREATE TRIGGER broken BEFORE DELETE ON ${table} BEGIN SELECT RAISE(ABORT, 'disk full'); END`);
  expect(() => store.deleteRun('run-1')).toThrow('disk full');
  expect(tables()).toEqual(before);
  db.execSync('DROP TRIGGER broken');
  store.deleteRun('run-1');
  expect(ids()).toEqual([]);
});

it('never deletes a run that is being recorded or paused', () => {
  store.createRun(newRun());
  store.appendFix('run-1', 0, fixAt(0, 0));
  expect(() => store.deleteRun('run-1')).toThrow('run_not_found');
  store.pause('run-1', T0 + 1000);
  expect(() => store.deleteRun('run-1')).toThrow('run_not_found');
  expect(left('run-1')).toEqual([1, 1, 1]);
});

it('knows which runs were in a confirmed backup, and no longer counts a deleted run as missing', () => {
  [1, 2, 3].forEach((n) => addRun(n));
  store.confirmBackup(['run-1'], T0);
  expect(['run-1', 'run-2'].map((id) => store.isBackedUp(id))).toEqual([true, false]);
  expect(store.backupState().missing).toBe(2);
  store.deleteRun('run-2');
  expect(store.backupState().missing).toBe(1);
  store.deleteRun('run-1');
  expect(store.backupState().missing).toBe(1);
});

it('comes back exactly from an old backup, and is not in a new one', async () => {
  addRun(1);
  addRun(2);
  const original = store.loadRun('run-1');
  const old = await backup();
  while (analyzeNext(store));
  store.deleteRun('run-1');
  expect((await backup()).ids).toEqual(['run-2']);

  const opened = await openBackup(old.zip, 'right');
  expect(await restoreBackup(store, opened!, () => {})).toEqual({ added: 1, present: 1, failed: 0 });
  expect(store.loadRun('run-1')).toEqual(original);
  expect(store.isBackedUp('run-1')).toBe(true);
});
