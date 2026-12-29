import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ActivityType } from '../../src/core/activityType';
import { editActivity, openActivity } from '../../src/core/activity';
import { openBackup, restoreBackup, writeBackup } from '../../src/core/backup';
import { createCloudBackup } from '../../src/core/cloud/cloudBackup';
import type { Gear, GearEdit } from '../../src/core/gear';
import type { RunSummary } from '../../src/core/types';
import { createSqlRunStore } from '../../src/data/sqlRunStore';
import { FakeCloud, FakePasswords, nodeCrypto } from '../support/cloud';
import { FakeZip } from '../support/fakeZip';
import { DROP_GEAR, fixAt, newRun, T0 } from '../support/fixtures';
import { openDb, type TestDb } from '../support/nodeSqlite';

const PASSWORD = 'K7MQP-3XWRA-H9DTE-V4NCB-8GYJU';
const none = () => {};
const open: TestDb[] = [];
let online: FakeCloud;
let clock: number;

function phone() {
  const db = openDb(':memory:');
  open.push(db);
  const store = createSqlRunStore(db);
  const cloud = createCloudBackup({
    store, server: online.server, crypto: nodeCrypto, passwords: new FakePasswords(), now: () => clock, isRecording: () => false,
  });
  const p = {
    db, store, cloud,
    sync: async () => { cloud.refresh(); await cloud.sync(); },
    setUp: async () => { await cloud.setUp(PASSWORD); await cloud.sync(); },
    restore: () => cloud.restore(PASSWORD, none),
    save: (id: string, over: Partial<GearEdit> = {}) => store.saveGear({ id, kind: 'bike', name: null, startKm: 0, ...over }, ++clock),
    /** `n` decides the order. */
    add: (n: number, gear: Gear | null = null, type: ActivityType = 'road', distanceM = 1000) => {
      const [id, at] = [`run-${n}`, T0 + n * 100_000];
      store.createRun(newRun({ id, type, startedAt: at, gear }));
      store.appendFix(id, 0, fixAt(n * 100_000, 0));
      store.finish(id, at + 60_000, { elapsedMs: 60_000, distanceM, pointCount: 1 });
    },
    edit: (n: number, gear: Gear | null) => {
      const activity = openActivity(store, `run-${n}`)!;
      const { type, name, description, labels } = activity.run;
      return editActivity(store, activity, { type, name, description, labels, gear }, ++clock);
    },
    gearOf: (n: number) => store.loadRun(`run-${n}`)!.run.gear,
  };
  return p;
}
let a: ReturnType<typeof phone>;
beforeEach(() => {
  online = new FakeCloud();
  clock = T0 + 86_400_000;
  a = phone();
});
afterEach(() => { open.splice(0).forEach((db) => db.close()); });

describe('on the phone', () => {
  it('starts empty, and can have several of the same kind and name', () => {
    expect(a.store.listGear()).toEqual([]);
    a.save('1', { kind: 'mountainbike', name: 'Mud' });
    a.save('2', { kind: 'mountainbike', name: 'Mud', startKm: 40 });
    expect(a.store.listGear()).toMatchObject([
      { id: '1', name: 'Mud', startKm: 0, isHidden: false, count: 0, distanceM: 0 }, { id: '2', name: 'Mud', startKm: 40, count: 0, distanceM: 0 },
    ]);
  });

  it('counts the finished activities of each piece, also after editing and deleting', () => {
    const [bike, shoes] = [a.save('b'), a.save('s', { kind: 'shoes' })];
    a.add(1, bike);
    a.add(2, bike, 'cycling', 2500);
    a.add(3, shoes);
    a.add(4);
    a.store.createRun(newRun({ id: 'busy', gear: bike }));
    const figures = () => Object.fromEntries(a.store.listGear().map(({ id, count, distanceM }) => [id, [count, distanceM]]));
    expect(figures()).toEqual({ b: [2, 3500], s: [1, 1000] });
    a.edit(3, bike);
    a.store.deleteRun('run-2');
    expect(figures()).toEqual({ b: [2, 1000 + a.store.loadRun('run-3')!.run.distanceM], s: [0, 0] });
  });

  it('is on the activity from the start, and shows changes on older ones', () => {
    const bike = a.save('b', { name: 'Old' });
    a.add(1, bike);
    expect([a.gearOf(1), a.store.listFinished()[0]!.gear]).toEqual([bike, bike]);
    const changed = a.save('b', { kind: 'racebike', name: 'New', startKm: 5 });
    expect(a.gearOf(1)).toEqual(changed);
    a.edit(1, null);
    expect(a.gearOf(1)).toBeNull();
  });

  it('keeps the gear of a recording that was cut off', () => {
    const bike = a.save('b');
    a.store.createRun(newRun({ id: 'busy', gear: bike }));
    expect(createSqlRunStore(a.db).loadRun('busy')!.run.gear).toEqual(bike);
  });

  it('suggests what the newest activity of the type has', () => {
    const [bike, shoes] = [a.save('b'), a.save('s', { kind: 'shoes' })];
    expect(a.store.lastGear('cycling')).toBeNull();
    a.add(2, bike, 'cycling');
    a.add(1, shoes, 'cycling');
    a.add(3, shoes, 'road');
    expect([a.store.lastGear('cycling')?.id, a.store.lastGear('road')?.id]).toEqual(['b', 's']);
    a.edit(2, shoes);
    expect(a.store.lastGear('cycling')?.id).toBe('s');
    a.store.setGearHidden('s', true, ++clock);
    expect(a.store.lastGear('cycling')).toBeNull();
    a.edit(2, null);
    a.store.setGearHidden('s', false, ++clock);
    // None is also a choice.
    expect(a.store.lastGear('cycling')).toBeNull();
  });

  it('stays on its activities when hidden, and keeps its total', () => {
    a.add(1, a.save('b'));
    a.store.setGearHidden('b', true, ++clock);
    expect(a.gearOf(1)).toMatchObject({ id: 'b', isHidden: true });
    expect(a.store.listGear()).toMatchObject([{ isHidden: true, count: 1, distanceM: 1000 }]);
    // Changing it does not show it again.
    expect(a.save('b', { name: 'X' }).isHidden).toBe(true);
  });

  it('is taken off its activities when deleted, completely or not at all', () => {
    a.add(1, a.save('b'));
    a.add(2, a.save('s'));
    a.db.execSync("CREATE TRIGGER full BEFORE DELETE ON gear BEGIN SELECT RAISE(ABORT, 'disk full'); END");
    expect(() => a.store.deleteGear('b', ++clock)).toThrow('disk full');
    expect(a.gearOf(1)?.id).toBe('b');
    a.db.execSync('DROP TRIGGER full');
    a.store.deleteGear('b', ++clock);
    expect([a.gearOf(1), a.gearOf(2)?.id, a.store.listFinished().length]).toEqual([null, 's', 2]);
  });

  it('is not there after the update of an older database, and works from then on', () => {
    a.add(1);
    const before = a.store.loadRun('run-1');
    a.db.execSync(`${DROP_GEAR}; PRAGMA user_version = 11`);
    const store = createSqlRunStore(a.db);
    expect([store.loadRun('run-1'), store.listGear()]).toEqual([before, []]);
    store.saveGear({ id: 'b', kind: 'bike', name: null, startKm: 0 }, 1);
    expect(store.listGear()).toHaveLength(1);
  });
});

describe('an export', () => {
  const keywordsOf = ({ gear }: RunSummary) => (gear ? [gear.name ?? `kind:${gear.kind}`] : []);
  const exported = async () => {
    const zip = new FakeZip();
    await writeBackup(a.store, zip, none, keywordsOf);
    return zip;
  };
  const restore = async (p: typeof a, zip: FakeZip) => restoreBackup(p.store, (await openBackup(zip, 'right'))!, none);

  it('gives the gear of the activities back, with everything about it', async () => {
    a.add(1, a.save('b', { name: 'Flits', startKm: 3200 }));
    a.add(2, a.save('s', { kind: 'shoes' }));
    a.save('unused');
    a.store.setGearHidden('b', true, ++clock);
    const zip = await exported();
    expect(zip.content.get('run-001.gpx')).toContain('<keywords>Flits</keywords>');
    expect(zip.content.get('run-002.gpx')).toContain('<keywords>kind:shoes</keywords>');
    expect(zip.content.get('run-001.gpx')).not.toContain('3200');
    const b = phone();
    await restore(b, zip);
    expect(b.store.listGear()).toEqual(a.store.listGear().filter(({ id }) => id !== 'unused'));
    expect([b.gearOf(1), b.gearOf(2)]).toEqual([a.gearOf(1), a.gearOf(2)]);
  });

  it('leaves gear on the phone as it is, and brings deleted gear back', async () => {
    a.add(1, a.save('b', { name: 'Old' }));
    a.add(2, a.save('s', { name: 'Shoes' }));
    const zip = await exported();
    const now = a.save('b', { name: 'New' });
    a.store.deleteGear('s', ++clock);
    ['run-1', 'run-2'].forEach((id) => a.store.deleteRun(id));
    await restore(a, zip);
    expect([a.gearOf(1), a.gearOf(2)?.name]).toEqual([now, 'Shoes']);
  });

  it('takes the last change when the files differ, in any order', async () => {
    const zip = await exportedTwo();
    const file = (n: number) => JSON.parse(String(zip.content.get(`run-00${n}.json`)));
    for (const [first, second] of [[1, 9], [9, 1]] as const) {
      const [one, two] = [file(1), file(2)];
      Object.assign(one.run.gear, { name: `at ${first}`, changedAt: first });
      Object.assign(two.run.gear, { name: `at ${second}`, changedAt: second });
      zip.content.set('run-001.json', JSON.stringify(one));
      zip.content.set('run-002.json', JSON.stringify(two));
      const b = phone();
      await restore(b, zip);
      expect(b.store.listGear()).toMatchObject([{ name: 'at 9', count: 2 }]);
    }
  });
  async function exportedTwo() {
    const bike = a.save('b');
    a.add(1, bike);
    a.add(2, bike);
    return exported();
  }

  it('never loses an activity by wrong gear', async () => {
    const zip = await exportedTwo();
    const one = JSON.parse(String(zip.content.get('run-001.json')));
    one.run.gear = { kind: 'bike' };
    zip.content.set('run-001.json', JSON.stringify(one));
    const b = phone();
    expect(await restore(b, zip)).toEqual({ added: 2, present: 0, failed: 0 });
    expect([b.gearOf(1), b.gearOf(2)?.id]).toEqual([null, 'b']);
  });

  it('leaves no gear behind of a restore that was cut off', async () => {
    const zip = await exportedTwo();
    const b = phone();
    const commit = b.store.commitRestored;
    b.store.commitRestored = () => { throw new Error('cut off'); };
    await restore(b, zip).catch(none);
    expect([b.store.listGear(), b.store.listFinished()]).toEqual([[], []]);
    b.store.commitRestored = commit;
    createSqlRunStore(b.db).discardRestored();
    expect(b.db.getAllSync('SELECT * FROM restoring_gear', [])).toEqual([]);
    await restore(b, zip);
    expect(b.store.listGear()).toMatchObject([{ id: 'b', count: 2 }]);
  });
});

describe('the cloud backup', () => {
  const seen = async () => {
    const b = phone();
    await b.restore();
    return b;
  };

  it('gets the activities again after gear was linked, changed, hidden and deleted', async () => {
    const bike = a.save('b', { name: 'One' });
    a.add(1, bike);
    a.add(2);
    await a.setUp();
    const steps: [() => unknown, number, object | null][] = [
      [() => a.save('b', { name: 'Two', startKm: 7 }), 1, { name: 'Two', startKm: 7 }],
      [() => a.store.setGearHidden('b', true, ++clock), 1, { isHidden: true }],
      [() => a.edit(2, a.gearOf(1)), 1, { isHidden: true }],
      [() => a.store.deleteGear('b', ++clock), 2, null],
    ];
    for (const [step, waiting, expected] of steps) {
      step();
      expect(a.cloud.status().waiting).toBe(waiting);
      await a.sync();
      expect(a.cloud.status().waiting).toBe(0);
      const gear = (await seen()).gearOf(1);
      if (expected) expect(gear).toMatchObject(expected);
      else expect(gear).toBeNull();
    }
  });

  it('uploads nothing again after a restore, unless the phone has the gear differently', async () => {
    a.add(1, a.save('b', { name: 'Online' }));
    a.add(2);
    await a.setUp();
    const b = await seen();
    expect(b.cloud.status().waiting).toBe(0);
    const c = phone();
    c.save('b', { name: 'Here' });
    await c.restore();
    expect(c.gearOf(1)?.name).toBe('Here');
    await c.sync();
    expect((await seen()).gearOf(1)?.name).toBe('Here');
  });
});

describe('an activity with gear and labels', () => {
  const both = (p: typeof a) => {
    const { gear, labels } = p.store.loadRun('run-1')!.run;
    return [gear?.id ?? null, labels];
  };
  beforeEach(() => {
    a.add(1, a.save('b', { name: 'Flits' }));
    const activity = openActivity(a.store, 'run-1')!;
    editActivity(a.store, activity, { ...activity.run, labels: ['draf:race', 'Long run'] }, ++clock, ['Long run']);
  });

  it('gets both back from an export and from the cloud', async () => {
    const zip = new FakeZip();
    await writeBackup(a.store, zip, none, () => []);
    const b = phone();
    await restoreBackup(b.store, (await openBackup(zip, 'right'))!, none);
    await a.setUp();
    const c = phone();
    await c.restore();
    expect(both(a)).toEqual(['b', ['draf:race', 'Long run']]);
    expect([both(b), both(c)]).toEqual([both(a), both(a)]);
  });

  it('keeps the one when the other is deleted', () => {
    a.store.deleteLabel('Long run', ++clock);
    expect(both(a)).toEqual(['b', ['draf:race']]);
    a.store.deleteGear('b', ++clock);
    expect(both(a)).toEqual([null, ['draf:race']]);
  });
});
