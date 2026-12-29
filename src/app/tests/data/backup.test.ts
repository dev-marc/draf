import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { analyzeNext } from '../../src/core/activity';
import { MANIFEST, openBackup, restoreBackup, writeBackup, type BackupErrorCode } from '../../src/core/backup';
import { writeGpx } from '../../src/core/gpx';
import type { RunSummary } from '../../src/core/types';
import { createSqlRunStore } from '../../src/data/sqlRunStore';
import { FakeZip } from '../support/fakeZip';
import { DROP_GEAR, DROP_LABELS, fixAt, newRun, SHARES_TABLE, T0 } from '../support/fixtures';
import { openDb, type TestDb } from '../support/nodeSqlite';

const HOUR = 3_600_000;
let folder: string;
const open: TestDb[] = [];
beforeEach(() => { folder = mkdtempSync(join(tmpdir(), 'draf-backup-')); });
afterEach(() => {
  open.splice(0).forEach((db) => db.close());
  rmSync(folder, { recursive: true, force: true });
});

function phone(name = 'runs.db') {
  const db = openDb(join(folder, name));
  open.push(db);
  return { db, store: createSqlRunStore(db) };
}
type Store = ReturnType<typeof phone>['store'];

/** A finished run with a pause, an inaccurate point and a point without height. */
function addRun(store: Store, n: number, points = 250) {
  const at = T0 + n * HOUR;
  const id = `run-${n}`;
  store.createRun(newRun({ id, type: n === 2 ? 'cycling' : 'road', startedAt: at }));
  for (let i = 0; i < points; i++) {
    store.appendFix(id, 0, fixAt(n * HOUR + i * 1000, i / 3, i === 3 ? { acc: 80 } : i === 4 ? { alt: null, mslAlt: null, acc: null } : {}));
  }
  store.pause(id, at + 300_000);
  store.resume(id, 1, at + 400_000);
  if (points > 0) store.appendFix(id, 1, fixAt(n * HOUR + 401_000, 90));
  store.finish(id, at + 500_000, { elapsedMs: 400_000, distanceM: 83.1 / 3, pointCount: points });
}
const all = (store: Store) => store.listFinished().map((run) => store.loadRun(run.id));
const none = () => {};
const keywordsOf = ({ labels, gear }: RunSummary) => [...labels, ...(gear ? [gear.kind] : [])];

async function backup(store: Store, zip = new FakeZip()) {
  const ids = await writeBackup(store, zip, none, keywordsOf);
  return { zip, ids };
}
async function restore(store: Store, zip: FakeZip, progress: (n: number, of: number) => void = none) {
  const opened = await openBackup(zip, 'right');
  return restoreBackup(store, opened!, progress);
}

describe('a backup', () => {
  it('gives an empty phone back everything exactly, also a run without points', async () => {
    const { store } = phone();
    [1, 2].forEach((n) => addRun(store, n));
    addRun(store, 3, 0);
    const { zip, ids } = await backup(store);
    expect(ids).toEqual(['run-1', 'run-2', 'run-3']);

    const other = phone('other.db');
    const progress: number[][] = [];
    expect(await restore(other.store, zip, (...p) => progress.push(p))).toEqual({ added: 3, present: 0, failed: 0 });
    expect(all(other.store)).toEqual(all(store));
    expect(all(other.store)).toHaveLength(3);
    expect(progress).toEqual([[0, 3], [1, 3], [2, 3], [3, 3]]);
  });

  it('works the same without a password, whatever is typed', async () => {
    const { store } = phone();
    [1, 2].forEach((n) => addRun(store, n));
    const { zip } = await backup(store, new FakeZip(null));
    const opened = await openBackup(zip, 'anything');
    expect(opened!.password).toBeNull();
    const other = phone('other.db');
    expect(await restoreBackup(other.store, opened!, none)).toEqual({ added: 2, present: 0, failed: 0 });
    expect(all(other.store)).toEqual(all(store));
  });

  it('gets the analysed distance again after restoring, with the same points', async () => {
    const { store } = phone();
    addRun(store, 1);
    const live = store.listFinished()[0]!.distanceM;
    const { zip } = await backup(store);
    while (analyzeNext(store));
    const [analyzed] = all(store);
    expect(Math.abs(analyzed!.run.distanceM - live)).toBeGreaterThan(1);

    const other = phone('other.db');
    await restore(other.store, zip);
    expect(other.store.listFinished()[0]!.distanceM).toBe(live);
    while (analyzeNext(other.store));
    expect(all(other.store)).toEqual([analyzed]);
  });

  it('has the oldest run first, GPX files like the button makes, and no dates in the names', async () => {
    const { store } = phone();
    addRun(store, 2);
    addRun(store, 1, 0);
    const { zip } = await backup(store);
    expect([...zip.content.keys()]).toEqual([MANIFEST, 'run-001.json', 'run-002.json', 'run-002.gpx']);
    expect(zip.content.get('run-002.gpx')).toBe(writeGpx(store.loadRun('run-2')!, 'Unwind Ride', []));
  });

  it('fails as a whole when a run cannot be written', async () => {
    const { store } = phone();
    addRun(store, 1);
    const zip = new FakeZip();
    zip.add = async (files) => { if (files[0]!.name !== MANIFEST) throw new Error('full'); };
    await expect(backup(store, zip)).rejects.toThrow('full');
  });
});

describe('restoring', () => {
  it('adds nothing the second time and never changes a run that is there', async () => {
    const { store } = phone();
    addRun(store, 1);
    const { zip } = await backup(store);
    const other = phone('other.db');
    addRun(other.store, 1, 7);
    addRun(other.store, 9);
    const before = all(other.store);
    expect(await restore(other.store, zip)).toEqual({ added: 0, present: 1, failed: 0 });
    expect(all(other.store)).toEqual(before);
  });

  it('skips a damaged run and counts it, also when its file is gone or holds nonsense', async () => {
    const { store } = phone();
    [1, 2, 3, 4, 5].forEach((n) => addRun(store, n));
    const { zip } = await backup(store);
    zip.broken.set('run-001.json', 'damaged');
    zip.broken.set('run-002.json', 'wrongPassword'); // damage in the part that checks the password
    zip.content.delete('run-003.json');
    zip.content.set('run-004.json', '{"format":1}');
    const other = phone('other.db');
    expect(await restore(other.store, zip)).toEqual({ added: 1, present: 0, failed: 4 });
    expect(all(other.store)).toEqual([store.loadRun('run-5')]);
  });

  it('still works when the list of contents is damaged', async () => {
    const { store } = phone();
    addRun(store, 1);
    const { zip } = await backup(store);
    zip.broken.set(MANIFEST, 'damaged');
    expect(await restore(phone('other.db').store, zip)).toEqual({ added: 1, present: 0, failed: 0 });
  });

  it('puts more than 999 runs in the right order', async () => {
    const zip = new FakeZip();
    await zip.add([{ name: MANIFEST, content: '{"format":1,"runs":3}' }, ...['run-1000.json', 'run-999.json', 'run-002.json'].map((name) => ({ name, content: '' }))]);
    expect((await openBackup(zip, 'right'))!.entries).toEqual(['run-002.json', 'run-999.json', 'run-1000.json']);
  });

  it('tells a wrong password apart, also when one file is damaged', async () => {
    const { store } = phone();
    [1, 2].forEach((n) => addRun(store, n));
    const { zip } = await backup(store);
    expect(await openBackup(zip, 'wrong')).toBeNull();
    zip.broken.set(MANIFEST, 'damaged');
    expect(await openBackup(zip, 'wrong')).toBeNull();
  });

  it('restores the last run when all files before it are damaged', async () => {
    const { store } = phone();
    [1, 2, 3, 4, 5, 6, 7].forEach((n) => addRun(store, n));
    const { zip } = await backup(store);
    [...zip.content.keys()].filter((name) => name !== 'run-007.json').forEach((name) => zip.broken.set(name, 'damaged'));
    expect(await restore(phone('other.db').store, zip)).toEqual({ added: 1, present: 0, failed: 6 });
  });

  it('needs only a few files to see that a password is wrong', async () => {
    const { store } = phone();
    [1, 2, 3, 4, 5, 6, 7].forEach((n) => addRun(store, n));
    const { zip } = await backup(store);
    expect(await openBackup(zip, 'wrong')).toBeNull();
    expect(zip.reads).toBe(5);
  });

  const refused = async (code: BackupErrorCode, edit: (zip: FakeZip) => void) => {
    const { store } = phone();
    [1, 2].forEach((n) => addRun(store, n));
    const { zip } = await backup(store);
    edit(zip);
    const other = phone('other.db');
    addRun(other.store, 7);
    const before = all(other.store);
    await expect(restore(other.store, zip)).rejects.toMatchObject({ code });
    expect(all(other.store)).toEqual(before);
    expect(other.db.getAllSync('SELECT id FROM runs', [])).toHaveLength(1);
  };

  it('refuses another zip', () => refused('notBackup', (zip) => { zip.content.delete(MANIFEST); }));
  it('refuses a backup of which nothing can be read', () => refused('unreadable', (zip) => {
    [...zip.content.keys()].forEach((name) => zip.broken.set(name, 'damaged'));
  }));
  it('refuses a newer format', () => refused('tooNew', (zip) => { zip.content.set(MANIFEST, '{"format":2}'); }));
  it('refuses a newer format that shows halfway', () => refused('tooNew', (zip) => { zip.content.set('run-002.json', '{"format":2}'); }));
  it('refuses a backup that does not fit', () => refused('noSpace', (zip) => { zip.free = 10_000; }));
  it('undoes everything when the storage is full halfway', () => refused('noSpace', (zip) => { zip.broken.set('run-002.json', 'noSpace'); }));

  it('undoes everything when the database is really full halfway', async () => {
    const { store } = phone();
    [1, 2, 3, 4, 5, 6].forEach((n) => addRun(store, n, 500));
    const { zip } = await backup(store);
    const other = phone('other.db');
    addRun(other.store, 9);
    const before = all(other.store);
    const pages = other.db.getAllSync<{ page_count: number }>('PRAGMA page_count', [])[0]!.page_count;
    other.db.execSync(`PRAGMA max_page_count = ${pages + 30}`);
    let last = 0;
    await expect(restoreBackup(other.store, (await openBackup(zip, 'right'))!, (n) => { last = n; })).rejects.toMatchObject({ code: 'noSpace' });
    expect(last).toBeGreaterThan(0); // at least one run did fit
    expect(all(other.store)).toEqual(before);
  });

  it('hides a restore that was cut off by closing the app, and removes it at the next start', async () => {
    const { store } = phone();
    [1, 2].forEach((n) => addRun(store, n));
    const other = phone('other.db');
    other.store.addRestored(store.loadRun('run-1')!);
    expect(other.store.listFinished()).toEqual([]);
    expect(other.store.backupState().missing).toBe(0);
    const again = phone('other.db');
    expect(again.db.getAllSync('SELECT run_id FROM fixes UNION SELECT run_id FROM segments UNION SELECT id FROM runs', [])).toEqual([]);
    again.store.addRestored(store.loadRun('run-1')!);
  });
});

describe('what is backed up', () => {
  it('counts finished runs that are not in a confirmed backup', async () => {
    const { store } = phone();
    [1, 2].forEach((n) => addRun(store, n));
    expect(store.backupState()).toEqual({ lastBackupAt: null, missing: 2 });
    const { ids } = await backup(store);
    expect(store.backupState().missing).toBe(2); // made, but not confirmed yet
    addRun(store, 3);
    store.confirmBackup(ids, T0);
    store.createRun(newRun({ id: 'busy' }));
    expect(phone().store.backupState()).toEqual({ lastBackupAt: T0, missing: 1 });
  });

  it('counts restored runs as backed up', async () => {
    const { store } = phone();
    addRun(store, 1);
    const { zip } = await backup(store);
    const other = phone('other.db');
    await restore(other.store, zip);
    expect(other.store.backupState()).toEqual({ lastBackupAt: null, missing: 0 });
  });
});

it('updates a database of version 1.0 and keeps its runs', () => {
  const { db, store } = phone();
  addRun(store, 1);
  const before = all(store);
  db.execSync(DROP_GEAR);
  db.execSync('ALTER TABLE runs DROP COLUMN type; ALTER TABLE runs DROP COLUMN description; ALTER TABLE runs DROP COLUMN moving_s; ALTER TABLE runs DROP COLUMN name; DROP TABLE cloud_files; DROP TABLE cloud_backups; DROP TABLE trim_extras; ALTER TABLE runs DROP COLUMN backed_up; ALTER TABLE runs DROP COLUMN analyzed; DROP TABLE restoring; DROP TABLE settings; PRAGMA user_version = 1; ' + DROP_LABELS);
  const updated = phone();
  expect(all(updated.store)).toEqual(before);
  expect(updated.store.backupState().missing).toBe(1);
});

it('updates a database of version 1.0.0 from the store, and keeps its runs and settings', () => {
  const { db, store } = phone();
  addRun(store, 1);
  store.setLanguage('nl');
  const before = all(store);
  db.execSync(DROP_GEAR);
  db.execSync(`${SHARES_TABLE}; ALTER TABLE runs DROP COLUMN type; ALTER TABLE runs DROP COLUMN description; ALTER TABLE runs DROP COLUMN moving_s; ALTER TABLE runs DROP COLUMN name; DROP TABLE cloud_files; DROP TABLE cloud_backups; PRAGMA user_version = 4; ${DROP_LABELS}`);
  const updated = phone().store;
  expect(all(updated)).toEqual(before);
  expect([updated.language(), updated.backupState().missing, updated.cloudBackups('current')]).toEqual(['nl', 1, []]);
});
