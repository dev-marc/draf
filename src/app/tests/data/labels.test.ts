import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { editActivity, openActivity } from '../../src/core/activity';
import { openBackup, parseRun, restoreBackup, serializeRun, writeBackup } from '../../src/core/backup';
import { createSqlRunStore } from '../../src/data/sqlRunStore';
import { FakeZip } from '../support/fakeZip';
import { DROP_GEAR, DROP_LABELS, fixAt, newRun, T0 } from '../support/fixtures';
import { openDb, type TestDb } from '../support/nodeSqlite';

const open: TestDb[] = [];
function phone(...ids: string[]) {
  const db = openDb(':memory:');
  open.push(db);
  const store = createSqlRunStore(db);
  ids.forEach((id, i) => {
    store.createRun(newRun({ id, startedAt: T0 + i * 1000 }));
    store.appendFix(id, 0, fixAt(0, 0));
    store.finish(id, T0 + 60_000, { elapsedMs: 60_000, distanceM: 0, pointCount: 1 });
  });
  return { db, store };
}
type Store = ReturnType<typeof phone>['store'];
const label = (store: Store, id: string, labels: string[], made: string[] = []) => {
  const activity = openActivity(store, id)!;
  const { type, name, description, gear } = activity.run;
  return editActivity(store, activity, { type, name, description, labels, gear }, T0, made);
};
const names = (store: Store) => store.listLabels().map((info) => info.label);
const labelsOf = (store: Store, id: string) => store.loadRun(id)!.run.labels;
const info = (store: Store, name: string) => store.listLabels().find((of) => of.label === name);

let db: TestDb;
let store: Store;
beforeEach(() => { ({ db, store } = phone('run-1', 'run-2', 'run-3')); });
afterEach(() => { open.splice(0).forEach((of) => of.close()); });

describe('the labels to choose from', () => {
  it('are race and recovery at first, on a new phone and after an update, which keeps the runs', () => {
    expect(store.listLabels()).toEqual(['draf:race', 'draf:recovery'].map((of) => ({ label: of, isHidden: false, count: 0 })));
    const before = store.listFinished();
    db.execSync(`${DROP_GEAR}; ${DROP_LABELS}; PRAGMA user_version = 10`);
    const updated = createSqlRunStore(db);
    expect([names(updated), updated.listFinished()]).toEqual([['draf:race', 'draf:recovery'], before]);
  });

  it('get a label that is made, once, also after a restart', () => {
    label(store, 'run-1', ['Long run'], ['Long run']);
    store.addLabel('LONG RUN');
    expect(names(createSqlRunStore(db))).toEqual(['draf:race', 'draf:recovery', 'Long run']);
    expect(info(store, 'Long run')).toMatchObject({ count: 1 });
  });

  it('keep a label that no run has', () => {
    label(store, 'run-1', ['Long run'], ['Long run']);
    label(store, 'run-1', []);
    expect(info(store, 'Long run')).toEqual({ label: 'Long run', isHidden: false, count: 0 });
  });
});

describe('hiding', () => {
  it('keeps the label on the runs, also when one is saved again, until it is shown or typed', () => {
    label(store, 'run-1', ['draf:race']);
    store.setLabelHidden('draf:race', true);
    label(store, 'run-1', ['draf:race', 'draf:recovery']);
    expect([info(createSqlRunStore(db), 'draf:race'), labelsOf(store, 'run-1')])
      .toEqual([{ label: 'draf:race', isHidden: true, count: 1 }, ['draf:race', 'draf:recovery']]);
    store.setLabelHidden('draf:race', false);
    expect(info(store, 'draf:race')!.isHidden).toBe(false);
    store.setLabelHidden('draf:race', true);
    label(store, 'run-2', ['draf:race'], ['draf:race']);
    expect(info(store, 'draf:race')).toEqual({ label: 'draf:race', isHidden: false, count: 2 });
  });
});

describe('deleting', () => {
  it('takes the label off every run and leaves everything else', () => {
    label(store, 'run-1', ['draf:race', 'Long run'], ['Long run']);
    label(store, 'run-2', ['Long run']);
    label(store, 'run-3', ['draf:race']);
    const runs = db.getAllSync('SELECT * FROM runs', []);
    store.deleteLabel('Long run', T0);
    expect(names(store)).toEqual(['draf:race', 'draf:recovery']);
    expect(['run-1', 'run-2', 'run-3'].map((id) => labelsOf(store, id))).toEqual([['draf:race'], [], ['draf:race']]);
    expect(db.getAllSync('SELECT * FROM runs', [])).toEqual(runs);
  });

  it('also works for a standard label, which stays away after a restart and returns when it is made again', () => {
    store.deleteLabel('draf:race', T0);
    expect(names(createSqlRunStore(db))).toEqual(['draf:recovery']);
    store.addLabel('draf:race');
    expect(names(store)).toEqual(['draf:race', 'draf:recovery']);
  });

  it('changes nothing when it cannot be stored', () => {
    label(store, 'run-1', ['draf:race']);
    // The last thing that is written.
    db.execSync("CREATE TRIGGER full BEFORE DELETE ON labels BEGIN SELECT RAISE(ABORT, 'disk full'); END");
    expect(() => store.deleteLabel('draf:race', T0)).toThrow('disk full');
    expect([labelsOf(store, 'run-1'), names(store)]).toEqual([['draf:race'], ['draf:race', 'draf:recovery']]);
  });

  it('of a run also removes its labels', () => {
    label(store, 'run-1', ['draf:race']);
    store.deleteRun('run-1');
    expect([info(store, 'draf:race')!.count, db.getAllSync('SELECT * FROM run_labels', [])]).toEqual([0, []]);
  });
});

it('saves the labels of a run together with the rest, or nothing', () => {
  label(store, 'run-1', ['draf:race']);
  const activity = openActivity(store, 'run-1')!;
  db.execSync("CREATE TRIGGER full BEFORE INSERT ON run_labels BEGIN SELECT RAISE(ABORT, 'disk full'); END");
  const edit = { type: 'road', name: 'Other', description: null, labels: ['Long run'], gear: null } as const;
  expect(() => editActivity(store, activity, { ...edit, labels: [...edit.labels] }, T0, ['Long run'])).toThrow('disk full');
  expect([openActivity(store, 'run-1'), names(store)]).toEqual([activity, ['draf:race', 'draf:recovery']]);
});

describe('a backup', () => {
  const restore = async (to: Store, zip: FakeZip) => restoreBackup(to, (await openBackup(zip, 'right'))!, () => {});
  const backup = async (from: Store) => {
    const zip = new FakeZip();
    await writeBackup(from, zip, () => {}, ({ labels }) => labels.map((of) => (of === 'draf:race' ? 'Wedstrijd' : of)));
    return zip;
  };

  it('gives another phone the labels of the runs back, and those can then be chosen', async () => {
    label(store, 'run-1', ['draf:race', 'Long run'], ['Long run']);
    store.addLabel('Unused');
    const zip = await backup(store);
    expect(zip.content.get('run-001.gpx')).toContain('<keywords>Wedstrijd, Long run</keywords>');
    const other = phone().store;
    await restore(other, zip);
    const all = (of: Store) => of.listFinished().map((run) => [run.id, run.labels]);
    expect(all(other)).toEqual(all(store));
    expect(names(other)).toEqual(['draf:race', 'draf:recovery', 'Long run']);
  });

  it('brings a deleted label back, keeps a hidden one hidden, and uses the capitals of this phone', async () => {
    label(store, 'run-1', ['draf:race', 'draf:recovery', 'Long run'], ['Long run']);
    const zip = await backup(store);
    const other = phone().store;
    other.deleteLabel('draf:race', T0);
    other.setLabelHidden('draf:recovery', true);
    other.addLabel('LONG run');
    await restore(other, zip);
    expect(other.listLabels()).toEqual([
      { label: 'draf:race', isHidden: false, count: 1 }, { label: 'draf:recovery', isHidden: true, count: 1 }, { label: 'LONG run', isHidden: false, count: 1 },
    ]);
    expect(labelsOf(other, 'run-1')).toEqual(['draf:race', 'draf:recovery', 'LONG run']);
  });

  it('leaves no labels behind when restoring is cut off', () => {
    const other = phone();
    label(store, 'run-1', ['Long run'], ['Long run']);
    other.store.addRestored(store.loadRun('run-1')!);
    expect(names(other.store)).toEqual(['draf:race', 'draf:recovery']);
    const started = createSqlRunStore(other.db);
    expect([names(started), other.db.getAllSync('SELECT * FROM run_labels', [])]).toEqual([['draf:race', 'draf:recovery'], []]);
  });

  it('never loses a run because of its labels, and reads one from before there were labels', () => {
    const json = (labels: unknown) => JSON.stringify({ ...JSON.parse(serializeRun(store.loadRun('run-1')!)), run: { ...JSON.parse(serializeRun(store.loadRun('run-1')!)).run, labels } });
    expect(serializeRun(store.loadRun('run-1')!)).not.toContain('labels');
    expect([undefined, 'x', [1, 'Long run', 'long run']].map((of) => parseRun(json(of)).run.labels)).toEqual([[], [], ['Long run']]);
  });
});
