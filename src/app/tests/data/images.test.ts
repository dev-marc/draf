import { beforeEach, describe, expect, it } from 'vitest';
import { editActivity, openActivity } from '../../src/core/activity';
import { openBackup, restoreBackup, writeBackup } from '../../src/core/backup';
import { serializeRun } from '../../src/core/backup';
import { createSqlRunStore } from '../../src/data/sqlRunStore';
import { FakeZip } from '../support/fakeZip';
import { fixAt, newRun, T0 } from '../support/fixtures';
import { openDb } from '../support/nodeSqlite';

function phone(...runs: string[]) {
  const db = openDb(':memory:');
  const store = createSqlRunStore(db);
  runs.forEach((id, n) => {
    store.createRun(newRun({ id, startedAt: T0 + n * 3_600_000 }));
    [0, 1, 2].forEach((i) => store.appendFix(id, 0, fixAt(n * 3_600_000 + i * 1000, i * 5)));
    store.finish(id, T0 + n * 3_600_000 + 10_000, { elapsedMs: 10_000, distanceM: 10, pointCount: 3 });
  });
  return { db, store };
}
type Store = ReturnType<typeof phone>['store'];
const none = () => {};
const count = (db: ReturnType<typeof phone>['db'], table: string) => db.getAllSync(`SELECT * FROM ${table}`, []).length;

async function exported(store: Store, zip = new FakeZip()) {
  await writeBackup(store, zip, none, () => []);
  return zip;
}
async function restore(store: Store, zip: FakeZip) {
  return restoreBackup(store, (await openBackup(zip, 'right'))!, none, { ...store, readImage: zip.readImage });
}

describe('on the phone', () => {
  let db: ReturnType<typeof phone>['db'];
  let store: Store;
  beforeEach(() => { ({ db, store } = phone('run-1', 'run-2')); });

  it('keeps the order, and those of each activity apart', () => {
    store.saveImages('run-1', ['b', 'a', 'c']);
    store.saveImages('run-2', ['d']);
    store.saveImages('run-1', ['c', 'b']);
    expect([store.imagesOf('run-1'), store.imagesOf('run-2'), store.allImages().sort()]).toEqual([['c', 'b'], ['d'], ['b', 'c', 'd']]);
  });

  it('counts an activity with a new image as not in an export, but not when one is removed', () => {
    store.saveImages('run-1', ['a', 'b']);
    store.confirmBackup(['run-1', 'run-2'], T0);
    store.saveImages('run-1', ['b']);
    expect(store.isBackedUp('run-1')).toBe(true);
    store.saveImages('run-1', ['b', 'c']);
    expect([store.isBackedUp('run-1'), store.isBackedUp('run-2')]).toEqual([false, true]);
  });

  it('deletes them with their activity', () => {
    store.saveImages('run-1', ['a']);
    store.saveImages('run-2', ['b']);
    store.deleteRun('run-1');
    expect(store.allImages()).toEqual(['b']);
  });

  it('has nothing about them in what goes to the cloud backup, and does not upload the activity again for them', () => {
    const { id } = store.addCloudBackup({ id: 'backup', accessKey: 'key', role: 'current' });
    store.noteWaiting(id, T0);
    store.saveCloudFile(id, 'run-1', 'uploaded', T0);
    const uploads = () => db.getAllSync('SELECT * FROM cloud_files ORDER BY run_id', []);
    const before = uploads();
    const text = serializeRun(store.loadRun('run-1')!);
    const activity = openActivity(store, 'run-1')!;
    const { type, name, description, labels, gear } = activity.run;
    const edited = editActivity(store, activity, { type, name, description, labels, gear }, T0 + 1, [], ['secret-image']);
    expect([edited.images, store.imagesOf('run-1')]).toEqual([['secret-image'], ['secret-image']]);
    expect(uploads()).toEqual(before);
    expect(serializeRun(store.loadRun('run-1')!)).toBe(text);
    // Another change does upload it again.
    editActivity(store, edited, { type, name: 'New', description, labels, gear }, T0 + 2, [], ['secret-image']);
    expect(uploads()).not.toEqual(before);
    expect(serializeRun(store.loadRun('run-1')!)).not.toContain('image');
  });

  it('saves the images and the rest together or not at all', () => {
    store.saveImages('run-1', ['a']);
    const activity = openActivity(store, 'run-1')!;
    const { type, description, labels, gear } = activity.run;
    db.execSync("CREATE TRIGGER full BEFORE INSERT ON run_images WHEN NEW.position = 1 BEGIN SELECT RAISE(ABORT, 'disk full'); END");
    expect(() => editActivity(store, activity, { type, name: 'New', description, labels, gear }, T0, [], ['b', 'c'])).toThrow('disk full');
    expect([store.imagesOf('run-1'), store.loadRun('run-1')!.run.name]).toEqual([['a'], null]);
    expect(() => store.saveImages('run-1', ['b', 'c'])).toThrow('disk full');
    expect(store.imagesOf('run-1')).toEqual(['a']);
  });
});

describe('an export', () => {
  it('has the images beside their activity, and gives them back in order', async () => {
    const { store } = phone('run-1', 'run-2', 'run-3');
    store.saveImages('run-1', ['b', 'a']);
    store.saveImages('run-3', ['c']);
    const zip = await exported(store);
    expect([...zip.content.keys()].filter((name) => name.endsWith('.jpg'))).toEqual(['run-001-1.jpg', 'run-001-2.jpg', 'run-003-1.jpg']);
    const other = phone();
    expect(await restore(other.store, zip)).toEqual({ added: 3, present: 0, failed: 0, images: { failed: 0, completed: 0 } });
    expect(['run-1', 'run-2', 'run-3'].map(other.store.imagesOf)).toEqual([['new jpeg of b', 'new jpeg of a'], [], ['new jpeg of c']]);
    expect(count(other.db, 'restoring_images')).toBe(0);
  });

  it('can still be restored without images by a version that does not know them', async () => {
    const { store } = phone('run-1');
    store.saveImages('run-1', ['a']);
    const zip = await exported(store);
    const other = phone();
    // Version 1.4.0 only read files with this name.
    expect((await openBackup(zip, 'right'))!.entries).toEqual(['run-001.json']);
    expect(await restoreBackup(other.store, (await openBackup(zip, 'right'))!, none)).toEqual({ added: 1, present: 0, failed: 0 });
  });

  it('adds images to an activity on the phone that has none, and changes nothing else', async () => {
    const { store } = phone('run-1', 'run-2');
    store.saveImages('run-1', ['a']);
    store.saveImages('run-2', ['b']);
    const zip = await exported(store);
    store.saveImages('run-1', []);
    store.saveImages('run-2', ['own']);
    const run = store.loadRun('run-1')!;
    const activity = openActivity(store, 'run-1')!;
    editActivity(store, activity, { ...activity.run, name: 'Own name' }, T0);
    expect(await restore(store, zip)).toEqual({ added: 0, present: 2, failed: 0, images: { failed: 0, completed: 1 } });
    expect([store.imagesOf('run-1'), store.imagesOf('run-2')]).toEqual([['new jpeg of a'], ['own']]);
    expect(store.loadRun('run-1')!).toMatchObject({ run: { name: 'Own name' }, segments: run.segments });
    // Another time adds nothing.
    expect(await restore(store, zip)).toMatchObject({ images: { failed: 0, completed: 0 } });
    expect(store.allImages()).toHaveLength(2);
  });

  it('gives back the activity and the other images when one image is damaged', async () => {
    const { store } = phone('run-1');
    store.saveImages('run-1', ['a', 'b', 'c']);
    const zip = await exported(store);
    zip.broken.set('run-001-2.jpg', 'damaged');
    const other = phone();
    expect(await restore(other.store, zip)).toEqual({ added: 1, present: 0, failed: 0, images: { failed: 1, completed: 0 } });
    expect(other.store.imagesOf('run-1')).toEqual(['new jpeg of a', 'new jpeg of c']);
  });

  it('adds nothing at all when the storage is full halfway', async () => {
    const { store } = phone('run-1', 'run-2');
    store.saveImages('run-1', ['a']);
    store.saveImages('run-2', ['b']);
    const zip = await exported(store);
    zip.broken.set('run-002-1.jpg', 'noSpace');
    const other = phone('run-1');
    await expect(restore(other.store, zip)).rejects.toMatchObject({ code: 'noSpace' });
    expect([other.store.listFinished().map(({ id }) => id), other.store.allImages(), count(other.db, 'restoring_images')]).toEqual([['run-1'], [], 0]);
  });

  it('needs room for the images too', async () => {
    const { store } = phone('run-1');
    store.saveImages('run-1', ['a']);
    const zip = await exported(store);
    const size = zip.content.get('run-001.json')!.length;
    zip.content.set('run-001-1.jpg', 'x'.repeat(1_000_000));
    zip.free = 999_999 + size;
    await expect(openBackup(zip, 'right')).rejects.toMatchObject({ code: 'noSpace' });
  });

  it('never gives an activity more than five images, whatever is in the file', async () => {
    const { store } = phone('run-1');
    store.saveImages('run-1', ['1', '2', '3', '4', '5', '6', '7']);
    const other = phone();
    await restore(other.store, await exported(store));
    expect(other.store.imagesOf('run-1')).toHaveLength(5);

    // The same activity twice.
    const zip = await exported(store);
    for (const [name, content] of [...zip.content]) if (name.startsWith('run-001')) zip.content.set(name.replace('001', '002'), content);
    const third = phone();
    await restore(third.store, zip);
    expect(third.store.imagesOf('run-1')).toHaveLength(5);
  });
});
