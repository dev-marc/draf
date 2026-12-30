import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { RunEdit } from '../../src/core/types';
import { editActivity, openActivity } from '../../src/core/activity';
import { planTrim, timelineOf, trimActivity } from '../../src/core/trimEnd';
import { serializeRun } from '../../src/core/backup';
import { createCloudBackup } from '../../src/core/cloud/cloudBackup';
import { deriveKeys, fileNameOf } from '../../src/core/cloud/keys';
import { createSqlRunStore } from '../../src/data/sqlRunStore';
import { FakeCloud, FakePasswords, nodeCrypto } from '../support/cloud';
import { fixAt, newRun, T0 } from '../support/fixtures';
import { openDb, type TestDb } from '../support/nodeSqlite';

const DAY = 86_400_000;
const PASSWORD = 'K7MQP-3XWRA-H9DTE-V4NCB-8GYJU';
const OTHER = 'AAAAA-BBBBB-CCCCC-DDDDD-EEEEE';

let online: FakeCloud;
let clock: number;
const open: TestDb[] = [];

function phone() {
  const db = openDb(':memory:');
  open.push(db);
  const store = createSqlRunStore(db);
  const passwords = new FakePasswords();
  const recording = { on: false };
  /** Also a new process, with what is on the phone. */
  const start = () => createCloudBackup({
    store, server: online.server, crypto: nodeCrypto, passwords, now: () => clock, isRecording: () => recording.on,
  });
  const p = {
    db, store, passwords, recording, cloud: start(),
    restart: () => { p.cloud = start(); },
    sync: async () => { p.cloud.refresh(); await p.cloud.sync(); },
    setUp: async (password = PASSWORD) => { await p.cloud.setUp(password); await p.cloud.sync(); },
    ids: () => store.listFinished().map(({ id }) => id).sort(),
    add: (id: string, points = 2) => {
      store.createRun(newRun({ id, startedAt: T0 + open.length + p.ids().length * 1000 }));
      for (let i = 0; i < points; i++) store.appendFix(id, 0, fixAt(i * 1000, i * 3));
      store.finish(id, T0 + 60_000, { elapsedMs: 60_000, distanceM: 3 * points, pointCount: points });
    },
  };
  return p;
}
type TestPhone = ReturnType<typeof phone>;
let a: TestPhone;

const idOf = async (password: string) => (await deriveKeys(nodeCrypto.sha256, password)).id;
const nameOf = async (password: string, run: string) => fileNameOf(nodeCrypto.sha256, await deriveKeys(nodeCrypto.sha256, password), run);
const filesOf = (runs: string[], password = PASSWORD) => Promise.all(runs.map((run) => nameOf(password, run))).then((names) => names.sort());
const onlineFiles = async (password = PASSWORD) => [...online.files(await idOf(password)).keys()].sort();
const restore = (p: TestPhone, password = PASSWORD) => p.cloud.restore(password, () => {});

beforeEach(() => {
  online = new FakeCloud();
  clock = T0 + DAY;
  a = phone();
  ['run-1', 'run-2', 'run-3'].forEach((id) => a.add(id));
});
afterEach(() => { open.splice(0).forEach((db) => db.close()); });

describe('uploading', () => {
  it('never contacts the server until it is set up', async () => {
    a.cloud.refresh();
    await a.cloud.sync();
    a.store.deleteRun('run-1');
    await a.sync();
    expect(online.requests).toEqual([]);
    expect(a.cloud.status()).toMatchObject({ state: 'off', waiting: 0 });
  });

  it('uploads all runs after setup, then each new one, and nothing twice', async () => {
    await a.setUp();
    expect(await onlineFiles()).toEqual(await filesOf(['run-1', 'run-2', 'run-3']));
    expect(a.cloud.status()).toMatchObject({ state: 'on', waiting: 0, lastAt: clock, problem: null, isBusy: false });
    a.add('run-4');
    expect(a.cloud.status().waiting).toBe(1);
    await a.sync();
    await a.sync();
    expect(await onlineFiles()).toEqual(await filesOf(['run-1', 'run-2', 'run-3', 'run-4']));
    expect(online.methods().filter((m) => m === 'add')).toHaveLength(4);
  });

  it('sends nothing that is readable', async () => {
    await a.setUp();
    a.store.deleteRun('run-1');
    await a.sync();
    const keys = await deriveKeys(nodeCrypto.sha256, PASSWORD);
    const sent = JSON.stringify(online.requests);
    const readable = online.requests.flatMap(({ content }) => (content ? [Buffer.from(content, 'base64').toString('latin1')] : [])).join();
    const secrets = [PASSWORD, ...PASSWORD.split('-'), 'run-1', 'run-2', 'startedAt', 'distanceM', 'Kolkata', '-45', String(T0),
      ...[keys.encryptionKey, keys.nameKey].flatMap((key) => (['hex', 'base64', 'base64url'] as const).map((e) => Buffer.from(key).toString(e)))];
    for (const secret of secrets) {
      expect(sent).not.toContain(secret);
      expect(readable).not.toContain(secret);
    }
  });

  it('encrypts the same run differently every time', async () => {
    const [x, y] = [await nodeCrypto.encrypt('text', new Uint8Array(32), 'a'), await nodeCrypto.encrypt('text', new Uint8Array(32), 'a')];
    expect(x).not.toBe(y);
  });

  it('tries again after a failure, also in a new process', async () => {
    online.mode = 'offline';
    await a.setUp();
    expect(a.cloud.status()).toMatchObject({ state: 'on', waiting: 3, lastAt: null, problem: 'offline' });
    a.restart();
    online.mode = 'ok';
    await a.sync();
    expect(a.cloud.status()).toMatchObject({ waiting: 0, problem: null });
    expect(await onlineFiles()).toHaveLength(3);
  });

  it('is not confused when only the answer got lost', async () => {
    online.mode = 'answerLost';
    await a.setUp();
    for (let i = 0; i < 3; i++) await a.sync();
    online.mode = 'ok';
    await a.sync();
    expect(a.cloud.status().waiting).toBe(0);
    expect(await onlineFiles()).toEqual(await filesOf(['run-1', 'run-2', 'run-3']));
  });

  it('does nothing during a recording, and stops when one starts', async () => {
    a.recording.on = true;
    await a.setUp();
    expect(online.requests).toEqual([]);
    a.recording.on = false;
    // The runner starts during the first upload.
    online.before = (method) => { if (method === 'add') { a.recording.on = true; a.cloud.pause(); } };
    await a.sync();
    expect(online.methods().filter((m) => m === 'add')).toHaveLength(1);
    expect(online.cancelled).toBe(1);
    online.before = null;
    a.recording.on = false;
    await a.sync();
    expect(a.cloud.status().waiting).toBe(0);
  });

  it('says that runs are stuck only after more than a week', async () => {
    await a.setUp();
    online.mode = 'offline';
    a.add('run-4');
    await a.sync();
    const since = clock;
    clock = since + 7 * DAY;
    // A second run does not start the week again.
    a.add('run-5');
    await a.sync();
    expect(a.cloud.status()).toMatchObject({ waiting: 2, isStuck: false });
    clock++;
    expect(a.cloud.status()).toMatchObject({ waiting: 2, isStuck: true });
    online.mode = 'ok';
    await a.sync();
    expect(a.cloud.status()).toMatchObject({ waiting: 0, isStuck: false });
  });

  it('waits at a limit, and keeps working for the rest', async () => {
    await a.setUp();
    online.mode = 'off';
    a.add('run-4');
    await a.sync();
    expect(a.cloud.status()).toMatchObject({ waiting: 1, problem: 'refused' });
    online.mode = 'full';
    await a.sync();
    expect(a.cloud.status()).toMatchObject({ waiting: 1, problem: 'full' });
    a.store.deleteRun('run-1');
    await a.sync();
    expect(await onlineFiles()).toEqual(await filesOf(['run-2', 'run-3']));
  });

  it('skips a run that is too large and uploads the others', async () => {
    const add = online.server.add;
    const large = await nameOf(PASSWORD, 'run-2');
    const { CloudError } = await import('../../src/core/cloud/errors');
    online.server.add = async (b, name, content) => { if (name === large) throw new CloudError('tooLarge'); return add(b, name, content); };
    await a.setUp();
    expect(a.cloud.status()).toMatchObject({ waiting: 0, tooLarge: 1, problem: null });
    expect(await onlineFiles()).toEqual(await filesOf(['run-1', 'run-3']));
  });

  it('makes contact once a day, also without new runs', async () => {
    await a.setUp();
    const contacts = () => online.methods().filter((m) => m === 'open').length;
    const before = contacts();
    clock += DAY - 1;
    await a.sync();
    expect(contacts()).toBe(before);
    clock++;
    await a.sync();
    await a.sync();
    expect(contacts()).toBe(before + 1);
    // The clock was set back.
    clock -= 30 * DAY;
    await a.sync();
    expect(contacts()).toBe(before + 2);
  });

  it('uploads everything again when the backup was not used for a year', async () => {
    await a.setUp();
    online.backups.clear();
    clock += 400 * DAY;
    await a.sync();
    expect(await onlineFiles()).toEqual(await filesOf(['run-1', 'run-2', 'run-3']));
  });

  it('also does that when it finds out during an upload', async () => {
    await a.setUp();
    online.backups.clear();
    a.add('run-4');
    await a.sync();
    expect(await onlineFiles()).toHaveLength(4);
  });
});

describe('deleting', () => {
  it('deletes a run from the backup, later when there is no connection', async () => {
    await a.setUp();
    online.mode = 'offline';
    a.store.deleteRun('run-2');
    await a.sync();
    expect(await onlineFiles()).toHaveLength(3);
    a.restart();
    online.mode = 'ok';
    await a.sync();
    expect(await onlineFiles()).toEqual(await filesOf(['run-1', 'run-3']));
    const count = online.requests.length;
    await a.sync();
    expect(online.requests).toHaveLength(count);
  });

  it('leaves nothing behind when a run is deleted during its upload', async () => {
    let deleted = false;
    online.before = (method) => {
      if (method !== 'add' || deleted) return;
      deleted = true;
      a.store.deleteRun('run-3');
    };
    await a.setUp();
    expect(await onlineFiles()).toEqual(await filesOf(['run-1', 'run-2']));
  });

  it('turns off: deletes this backup only, and remembers nothing', async () => {
    const b = phone();
    b.add('other');
    await b.setUp(OTHER);
    await a.setUp();
    await a.cloud.turnOff();
    expect(await onlineFiles()).toEqual([]);
    expect(await onlineFiles(OTHER)).toHaveLength(1);
    expect(a.cloud.status().state).toBe('off');
    expect(a.passwords.saved.size).toBe(0);
    expect(a.ids()).toHaveLength(3);
    const count = online.requests.length;
    a.add('run-4');
    await a.sync();
    expect(online.requests).toHaveLength(count);
  });

  it('stays on when the server does not confirm it', async () => {
    await a.setUp();
    online.mode = 'offline';
    await expect(a.cloud.turnOff()).rejects.toThrow('offline');
    expect(a.cloud.status().state).toBe('on');
    online.mode = 'ok';
    a.add('run-4');
    await a.sync();
    expect(await onlineFiles()).toHaveLength(4);
  });

  it('turns off in the middle of the first uploads', async () => {
    let turningOff: Promise<void> | null = null;
    online.before = (method) => { if (method === 'add') turningOff ??= a.cloud.turnOff(); };
    await a.setUp();
    await turningOff;
    expect(await onlineFiles()).toEqual([]);
    expect(online.methods().filter((m) => m === 'add')).toHaveLength(1);
    expect(a.cloud.status().state).toBe('off');
  });
});

const edit = ({ store }: Pick<typeof a, 'store'>, change: Partial<RunEdit>, id = 'run-1') => {
  const activity = openActivity(store, id)!;
  const { type, name, description, labels, gear } = activity.run;
  editActivity(store, activity, { type, name, description, labels, gear, ...change }, clock);
};

describe('a trimmed end', () => {
  const trim = (ms: number) => {
    const data = a.store.loadRun('run-1')!;
    trimActivity(a.store, openActivity(a.store, 'run-1')!, planTrim(data, timelineOf(data), ms), clock);
  };
  const online1 = async () => {
    const b = phone();
    await restore(b);
    return b.store.loadRun('run-1')!.segments;
  };

  it('replaces the run online, also when it happened without internet', async () => {
    await a.setUp();
    online.mode = 'offline';
    trim(2000);
    await a.sync();
    online.mode = 'ok';
    await a.sync();
    expect([a.cloud.status().waiting, await online1()]).toEqual([0, a.store.loadRun('run-1')!.segments]);
  });

  it.each(['remove', 'add'] as const)('is there in the end when it happens during "%s"', async (moment) => {
    await a.setUp();
    edit(a, { name: 'Other' });
    online.before = (method) => {
      if (method !== moment) return;
      online.before = null;
      trim(2000);
    };
    await a.sync();
    await a.sync();
    expect([a.cloud.status().waiting, await online1()]).toEqual([0, a.store.loadRun('run-1')!.segments]);
  });
});

describe('a changed name', () => {
  const nameOnline = async (id = 'run-1') => {
    const b = phone();
    await restore(b);
    return b.store.loadRun(id)?.run.name;
  };
  const rename = (name: string | null, id = 'run-1') => edit(a, { name }, id);

  it('replaces only that run online, and it counts as waiting until then', async () => {
    await a.setUp();
    const before = online.methods().length;
    rename('Hills');
    expect(a.cloud.status().waiting).toBe(1);
    await a.sync();
    expect(online.methods().slice(before)).toEqual(['remove', 'add']);
    expect([a.cloud.status().waiting, await nameOnline(), await nameOnline('run-2')]).toEqual([0, 'Hills', null]);
    rename(null);
    await a.sync();
    expect(await nameOnline()).toBeNull();
  });

  it.each(['remove', 'add'] as const)('is there in the end when the name changes again during "%s"', async (moment) => {
    await a.setUp();
    rename('First');
    online.before = (method) => {
      if (method !== moment) return;
      online.before = null;
      rename('Second');
    };
    await a.sync();
    await a.sync();
    expect([a.cloud.status().waiting, await nameOnline()]).toEqual([0, 'Second']);
  });

  it('is there in the end when it changes during the first upload', async () => {
    online.before = (method) => {
      if (method !== 'add') return;
      online.before = null;
      a.store.listFinished().forEach(({ id }) => rename('Early', id));
    };
    await a.setUp();
    await a.sync();
    expect([a.cloud.status().waiting, await nameOnline(), await nameOnline('run-3')]).toEqual([0, 'Early', 'Early']);
  });

  it.each(['offline', 'answerLost'] as const)('is there in the end after a failure (%s), also in a new process', async (mode) => {
    await a.setUp();
    rename('Hills');
    online.mode = mode;
    await a.sync();
    expect(a.cloud.status().waiting).toBe(1);
    a.restart();
    await a.sync();
    online.mode = 'ok';
    await a.sync();
    expect([a.cloud.status().waiting, await nameOnline()]).toEqual([0, 'Hills']);
  });

  it('also goes for a changed type', async () => {
    await a.setUp();
    const before = online.methods().length;
    edit(a, { type: 'cycling' });
    expect(a.cloud.status().waiting).toBe(1);
    await a.sync();
    expect(online.methods().slice(before)).toEqual(['remove', 'add']);
    const [b, c] = [phone(), phone()];
    await restore(b);
    expect(['run-1', 'run-2'].map((id) => b.store.loadRun(id)!.run.type)).toEqual(['cycling', 'road']);
    // A run that is already on the phone keeps its own type, and that one goes online.
    c.add('run-1');
    edit(c, { type: 'walking' });
    await restore(c);
    await c.sync();
    const d = phone();
    await restore(d);
    expect([c, d].map(({ store }) => store.loadRun('run-1')!.run.type)).toEqual(['walking', 'walking']);
  });

  it('also goes for labels, and restoring does not replace them', async () => {
    await a.setUp();
    const before = online.methods().length;
    edit(a, { labels: ['draf:race', 'Long run'] });
    await a.sync();
    expect(online.methods().slice(before)).toEqual(['remove', 'add']);
    const [b, c, d] = [phone(), phone(), phone()];
    await restore(b);
    expect(['run-1', 'run-2'].map((id) => b.store.loadRun(id)!.run.labels)).toEqual([['draf:race', 'Long run'], []]);
    expect(b.store.listLabels().map(({ label }) => label)).toEqual(['draf:race', 'draf:recovery', 'Long run']);
    c.add('run-1');
    edit(c, { labels: ['Mine'] });
    await restore(c);
    await c.sync();
    await restore(d);
    expect([c, d].map(({ store }) => store.loadRun('run-1')!.run.labels)).toEqual([['Mine'], ['Mine']]);
  });

  it('also goes for every run that loses a deleted label, and for no other', async () => {
    edit(a, { labels: ['Long run'] }, 'run-1');
    edit(a, { labels: ['Long run', 'draf:race'] }, 'run-2');
    edit(a, { labels: ['draf:race'] }, 'run-3');
    await a.setUp();
    const before = online.methods().length;
    a.store.deleteLabel('Long run', clock);
    expect(a.cloud.status().waiting).toBe(2);
    await a.sync();
    expect(online.methods().slice(before).sort()).toEqual(['add', 'add', 'remove', 'remove']);
    const b = phone();
    await restore(b);
    expect(['run-1', 'run-2', 'run-3'].map((id) => b.store.loadRun(id)!.run.labels)).toEqual([[], ['draf:race'], ['draf:race']]);
  });

  it('also goes for a description, and restoring does not replace one', async () => {
    await a.setUp();
    const before = online.methods().length;
    edit(a, { description: 'Windy.\nWith Kim.' });
    await a.sync();
    expect(online.methods().slice(before)).toEqual(['remove', 'add']);
    const [b, c, d] = [phone(), phone(), phone()];
    await restore(b);
    expect(['run-1', 'run-2'].map((id) => b.store.loadRun(id)!.run.description)).toEqual(['Windy.\nWith Kim.', null]);
    c.add('run-1');
    edit(c, { description: 'Mine' });
    await restore(c);
    await c.sync();
    await restore(d);
    expect([c, d].map(({ store }) => store.loadRun('run-1')!.run.description)).toEqual(['Mine', 'Mine']);
  });

  it('does not bring back a run that was deleted', async () => {
    await a.setUp();
    rename('Hills');
    a.store.deleteRun('run-1');
    await a.sync();
    expect(await onlineFiles()).toEqual(await filesOf(['run-2', 'run-3']));
  });

  it('is not replaced by restoring, and goes online afterwards', async () => {
    await a.setUp();
    const b = phone();
    b.add('run-1');
    edit(b, { name: 'Mine' });
    await restore(b);
    await b.sync();
    expect([b.store.loadRun('run-1')!.run.name, await nameOnline()]).toEqual(['Mine', 'Mine']);
  });
});

describe('restoring', () => {
  it('gives an empty phone all data back exactly, and goes on with the same backup', async () => {
    a.store.saveAnalysis('run-1', { distanceM: 1234.5, movingS: 400 });
    await a.setUp();
    const b = phone();
    expect(await restore(b)).toEqual({ added: 3, present: 0, failed: 0 });
    await b.cloud.sync();
    for (const id of a.ids()) expect(serializeRun(b.store.loadRun(id)!)).toBe(serializeRun(a.store.loadRun(id)!));
    expect(b.cloud.status()).toMatchObject({ state: 'on', waiting: 0 });
    // Not in an export.
    expect(b.store.isBackedUp('run-1')).toBe(false);
    b.add('run-b');
    await b.sync();
    expect(await onlineFiles()).toEqual(await filesOf(['run-1', 'run-2', 'run-3', 'run-b']));
    expect(online.methods().filter((m) => m === 'add')).toHaveLength(4);
  });

  it('adds only what is missing, and uploads what was only on this phone', async () => {
    await a.setUp();
    const b = phone();
    b.add('run-2');
    b.add('run-b');
    expect(await restore(b)).toEqual({ added: 2, present: 1, failed: 0 });
    await b.cloud.sync();
    expect(b.ids()).toEqual(['run-1', 'run-2', 'run-3', 'run-b']);
    expect(await onlineFiles()).toEqual(await filesOf(b.ids()));
  });

  it('adds nothing twice when it is done again', async () => {
    await a.setUp();
    const b = phone();
    await restore(b);
    expect(await restore(b)).toEqual({ added: 0, present: 3, failed: 0 });
    expect(b.ids()).toEqual(a.ids());
  });

  it('changes nothing with a wrong password', async () => {
    await a.setUp();
    const b = phone();
    b.add('run-b');
    await expect(restore(b, OTHER)).rejects.toMatchObject({ code: 'missing' });
    expect(b.ids()).toEqual(['run-b']);
    expect(b.cloud.status().state).toBe('off');
    expect(b.passwords.saved.size).toBe(0);
    expect(online.backups.size).toBe(1);
  });

  it('skips and counts files that are damaged or swapped', async () => {
    a.add('run-4');
    await a.setUp();
    const files = online.files(online.only);
    const [one, two, three] = await Promise.all(['run-1', 'run-2', 'run-3'].map((id) => nameOf(PASSWORD, id)));
    const bytes = Buffer.from(files.get(one!)!, 'base64');
    bytes[40]! ^= 1;
    files.set(one!, bytes.toString('base64'));
    const swapped = files.get(two!)!;
    files.set(two!, files.get(three!)!);
    files.set(three!, swapped);
    const b = phone();
    expect(await restore(b)).toEqual({ added: 1, present: 0, failed: 3 });
    expect(b.ids()).toEqual(['run-4']);
  });

  it('adds nothing when the connection is lost halfway', async () => {
    await a.setUp();
    const b = phone();
    let reads = 0;
    online.before = (method) => { if (method === 'read' && ++reads === 3) online.mode = 'offline'; };
    await expect(restore(b)).rejects.toMatchObject({ code: 'offline' });
    expect(b.ids()).toEqual([]);
    expect(b.cloud.status().state).toBe('off');
    online.before = null;
    online.mode = 'ok';
    expect(await restore(b)).toMatchObject({ added: 3 });
  });
});

describe('a new password', () => {
  it('uploads everything again, and only then deletes the old backup', async () => {
    await a.setUp();
    const old = await idOf(PASSWORD);
    online.before = (method) => {
      if (method === 'close') expect(online.files([...online.backups.keys()].find((id) => id !== old)!).size).toBe(3);
    };
    await a.cloud.renew(OTHER);
    await a.cloud.sync();
    expect(await onlineFiles(OTHER)).toEqual(await filesOf(['run-1', 'run-2', 'run-3'], OTHER));
    expect(online.backups.get(old)).toMatchObject({ closed: true });
    expect(await onlineFiles()).toEqual([]);
    expect(online.methods().filter((m) => m === 'close')).toHaveLength(1);
    expect([...a.passwords.saved.values()]).toEqual([OTHER]);
    expect(a.cloud.status()).toMatchObject({ state: 'on', waiting: 0 });
  });

  it('continues after an interruption, and keeps the old backup until then', async () => {
    await a.setUp();
    let adds = 0;
    online.before = (method) => { if (method === 'add' && ++adds === 2) online.mode = 'offline'; };
    await a.cloud.renew(OTHER);
    await a.cloud.sync();
    expect(await onlineFiles()).toHaveLength(3);
    expect(a.cloud.status()).toMatchObject({ state: 'on', waiting: 2 });
    // Meanwhile a run is deleted and another one is added.
    a.store.deleteRun('run-1');
    a.add('run-4');
    a.restart();
    online.before = null;
    online.mode = 'ok';
    await a.sync();
    expect(await onlineFiles(OTHER)).toEqual(await filesOf(['run-2', 'run-3', 'run-4'], OTHER));
    expect(await onlineFiles()).toEqual([]);
  });

  it('keeps the old backup when a run starts halfway', async () => {
    await a.setUp();
    let adds = 0;
    online.before = (method) => { if (method === 'add' && ++adds === 2) a.recording.on = true; };
    await a.cloud.renew(OTHER);
    await a.cloud.sync();
    expect([(await onlineFiles()).length, (await onlineFiles(OTHER)).length]).toEqual([3, 2]);
    online.before = null;
    a.recording.on = false;
    await a.sync();
    expect([(await onlineFiles()).length, (await onlineFiles(OTHER)).length]).toEqual([0, 3]);
  });

  it('still deletes the old backup when that failed at first', async () => {
    await a.setUp();
    online.before = (method) => { if (method === 'close') online.mode = 'offline'; };
    await a.cloud.renew(OTHER);
    await a.cloud.sync();
    expect(await onlineFiles()).toHaveLength(3);
    online.before = null;
    online.mode = 'ok';
    a.restart();
    await a.sync();
    expect(await onlineFiles()).toEqual([]);
    expect(await onlineFiles(OTHER)).toHaveLength(3);
  });

  it('can be made twice in a row', async () => {
    await a.setUp();
    online.mode = 'offline';
    await a.cloud.renew(OTHER);
    await a.cloud.renew('FFFFF-GGGGG-HHHHH-JJJJJ-KKKKK');
    await a.cloud.sync();
    online.mode = 'ok';
    await a.sync();
    await a.sync();
    expect(await onlineFiles('FFFFF-GGGGG-HHHHH-JJJJJ-KKKKK')).toHaveLength(3);
    expect(await onlineFiles()).toEqual([]);
    expect(a.passwords.saved.size).toBe(1);
  });
});

describe('two phones', () => {
  it.each(['turnOff', 'renew'] as const)('the other phone does not bring a backup back after %s', async (action) => {
    await a.setUp();
    const b = phone();
    await restore(b);
    await b.cloud.sync();
    if (action === 'turnOff') await a.cloud.turnOff();
    else { await a.cloud.renew(OTHER); await a.cloud.sync(); }
    b.add('run-b');
    await b.sync();
    expect(b.cloud.status().state).toBe('closed');
    expect(await onlineFiles()).toEqual([]);
    const count = online.requests.length;
    clock += 30 * DAY;
    b.restart();
    await b.sync();
    expect(online.requests).toHaveLength(count);
    expect(b.ids()).toHaveLength(4);
  });

  it('the other phone hears it within a day without new runs, and can continue with the new password', async () => {
    await a.setUp();
    const b = phone();
    await restore(b);
    await a.cloud.renew(OTHER);
    await a.cloud.sync();
    clock += DAY;
    await b.sync();
    expect(b.cloud.status().state).toBe('closed');
    await expect(restore(b)).rejects.toMatchObject({ code: 'closed' });
    expect(await restore(b, OTHER)).toEqual({ added: 0, present: 3, failed: 0 });
    expect(b.cloud.status().state).toBe('on');
    expect([...b.passwords.saved.values()]).toEqual([OTHER]);
  });

  it('can set up a new backup after the old one was turned off elsewhere', async () => {
    await a.setUp();
    const b = phone();
    await restore(b);
    await a.cloud.turnOff();
    clock += DAY;
    await b.sync();
    await b.setUp(OTHER);
    expect(await onlineFiles(OTHER)).toHaveLength(3);
    expect(b.cloud.status().state).toBe('on');
  });
});

describe('a password that Android lost', () => {
  beforeEach(async () => {
    await a.setUp();
    a.passwords.saved.clear();
    a.restart();
    a.add('run-4');
    await a.sync();
  });

  it('asks for it again, and does not take another one', async () => {
    expect(a.cloud.status()).toMatchObject({ state: 'locked', waiting: 1 });
    const b = phone();
    b.add('run-b');
    await b.setUp(OTHER);
    await expect(restore(a, OTHER)).rejects.toMatchObject({ code: 'missing' });
    expect(a.ids()).not.toContain('run-b');
    expect(await restore(a)).toEqual({ added: 0, present: 3, failed: 0 });
    await a.cloud.sync();
    expect(a.cloud.status()).toMatchObject({ state: 'on', waiting: 0 });
    expect(await onlineFiles()).toHaveLength(4);
  });

  it('does not bring back a run that was deleted in the meantime', async () => {
    a.store.deleteRun('run-1');
    await a.cloud.sync();
    expect(await onlineFiles()).toHaveLength(3);
    expect(await restore(a)).toEqual({ added: 0, present: 2, failed: 0 });
    await a.cloud.sync();
    expect(a.store.listFinished().map(({ id }) => id).sort()).toEqual(['run-2', 'run-3', 'run-4']);
    expect(await onlineFiles()).toHaveLength(3);
  });

  it('can be replaced by a new one', async () => {
    await a.cloud.renew(OTHER);
    await a.cloud.sync();
    expect(await onlineFiles(OTHER)).toHaveLength(4);
    expect(await onlineFiles()).toEqual([]);
    expect(a.cloud.status().state).toBe('on');
  });

  it('can still be turned off', async () => {
    await a.cloud.turnOff();
    expect(await onlineFiles()).toEqual([]);
  });
});

it('does not turn on when the password cannot be kept', async () => {
  a.passwords.broken = true;
  await expect(a.cloud.setUp(PASSWORD)).rejects.toThrow('password_not_saved');
  expect(a.cloud.status().state).toBe('off');
  expect(online.requests).toEqual([]);
});
