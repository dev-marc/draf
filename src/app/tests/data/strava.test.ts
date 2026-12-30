import { afterEach, describe, expect, it, vi } from 'vitest';
import { analyzeNext } from '../../src/core/activity';
import { parseRun, serializeRun } from '../../src/core/backup';
import { readActivities } from '../../src/core/strava/activities';
import { StravaError } from '../../src/core/strava/errors';
import { discardSlowly, importActivities, type StravaFiles } from '../../src/core/strava/importActivities';
import { choose, compare, EVERYTHING } from '../../src/core/strava/plan';
import { readGpx } from '../../src/core/strava/route';
import { createSqlRunStore } from '../../src/data/sqlRunStore';
import { fixAt, newRun, T0 } from '../support/fixtures';
import { openDb, type TestDb } from '../support/nodeSqlite';
import { csvOf, gpxOf, points, START, type Row } from '../support/strava';

const open: TestDb[] = [];
afterEach(() => { open.splice(0).forEach((db) => db.close()); });
function phone() {
  const db = openDb(':memory:');
  open.push(db);
  return { db, store: createSqlRunStore(db) };
}
type Store = ReturnType<typeof phone>['store'];
const TABLES = ['runs', 'segments', 'fixes', 'run_labels', 'labels', 'gear', 'run_images', 'restoring', 'restoring_gear', 'restoring_images'];
const everything = (db: TestDb) => TABLES.map((table) => db.getAllSync(`SELECT * FROM ${table}`, []).map((row) => JSON.stringify(row)).sort());

const ZONE = { utcOffsetMin: () => 60, name: 'Europe/Amsterdam' };
let ids = 0;
const chosen = (store: Store, rows: Row[]) => choose(compare(readActivities(csvOf(rows)), {
  runs: store.listFinished(), gear: store.listGear(), labels: store.listLabels().map(({ label }) => label), labelOf: (tag) => tag, newId: () => `gear-${++ids}`, now: 5,
}), EVERYTHING);
const files = (over: Partial<StravaFiles> = {}): StravaFiles => ({
  route: async () => readGpx(gpxOf([points(0, 40), points(50, 60)])), photo: async (name) => `${name.replace(/\W/g, '')}-${++ids}.jpg`, ...over,
});
const start = (store: Store, rows: Row[], over?: Partial<StravaFiles>, isCancelled = () => false) =>
  importActivities(store, chosen(store, rows), files(over), ZONE, { onProgress: () => {}, isCancelled, pause: async () => {} });

const ROW = { file: 'activities/1.gpx', gear: 'Merk', tags: 'race', media: 'media/a.jpg|media/b.jpg', name: 'Rondje', description: 'Mooi' };

function own(store: Store) {
  store.createRun(newRun());
  [0, 1, 2].forEach((i) => store.appendFix('run-1', 0, fixAt(i * 1000, i * 3)));
  store.finish('run-1', T0 + 3000, { elapsedMs: 3000, distanceM: 6, pointCount: 3 });
}

describe('importing', () => {
  it('stores an activity with everything that belongs to it', async () => {
    const { store } = phone();
    expect(await start(store, [ROW])).toEqual({ added: 1, failed: 0, failedPhotos: 0 });
    const [run] = store.listFinished();
    expect(run).toMatchObject({
      id: 'strava-100', type: 'road', name: 'Rondje', description: 'Mooi', labels: ['race'], startedAt: START, endedAt: START + 60_000, elapsedMs: 50_000,
      utcOffsetMin: 60, timeZone: 'Europe/Amsterdam', pointCount: 52, gear: { name: 'Merk', kind: 'shoes' },
    });
    // By Draf, and not the 5 km of the file. The break does not count.
    expect(run!.distanceM).toBeGreaterThan(130);
    expect(run!.distanceM).toBeLessThan(160);
    expect(run!.movingS).toBeGreaterThan(40);
    expect(store.loadRun('strava-100')!.segments.map(({ fixes }) => fixes.length)).toEqual([41, 11]);
    expect(store.imagesOf('strava-100')).toEqual([expect.stringMatching(/^mediaajpg-/), expect.stringMatching(/^mediabjpg-/)]);
    expect(store.backupState().missing).toBe(1);
    // It is not analysed again, and an export can hold it.
    expect(store.nextUnanalyzed()).toBeNull();
    const data = store.loadRun('strava-100')!;
    expect(parseRun(serializeRun(data)).segments).toEqual(data.segments);
  });

  it('gives the same distance as an analysis by Draf afterwards', async () => {
    const { db, store } = phone();
    await start(store, [ROW]);
    const [before] = store.listFinished();
    db.runSync('UPDATE runs SET analyzed = 0, distance_m = 0, moving_s = NULL', []);
    analyzeNext(store);
    expect(store.listFinished()[0]).toEqual(before);
  });

  it('keeps the figures of Strava without GPS, and with a single point', async () => {
    const { store } = phone();
    await start(store, [{ id: '1', elapsed: '1800' }, { id: '2', elapsed: '1800', file: 'activities/2.gpx' }], { route: async () => readGpx(gpxOf([points(3, 3)])) });
    for (const run of store.listFinished()) {
      expect(run).toMatchObject({ distanceM: 5021.5, elapsedMs: 1_800_000, movingS: null, pointCount: 0, startedAt: START, endedAt: START + 1_800_000 });
      expect(() => parseRun(serializeRun(store.loadRun(run.id)!))).not.toThrow();
    }
    expect(store.nextUnanalyzed()).toBeNull();
  });

  it('leaves out what was cut off in Strava, but not when only the time was changed there', async () => {
    const { store } = phone();
    const route = async () => readGpx(gpxOf([points(0, 600)]));
    await start(store, [{ id: '1', elapsed: '100', file: 'activities/1.gpx' }, { id: '2', date: '19 dec 2026, 08:00:00', elapsed: '600', file: 'activities/2.gpx' }], { route });
    const ends = Object.fromEntries(store.listFinished().map(({ id, startedAt, endedAt, pointCount }) => [id, [startedAt - START, endedAt! - START, pointCount]]));
    expect(ends).toEqual({ 'strava-1': [0, 110_000, 111], 'strava-2': [0, 600_000, 601] });
  });

  it('counts a damaged route and photo, and goes on', async () => {
    const { store } = phone();
    const fail = (bad: string) => async (name: string) => { if (name === bad) throw new Error('damaged'); return name; };
    const result = await start(store, [{ ...ROW, file: 'activities/bad.gpx' }, ROW], {
      route: async (name) => { await fail('activities/bad.gpx')(name); return readGpx(gpxOf([points(0, 9)])); }, photo: fail('media/a.jpg'),
    });
    expect(result).toEqual({ added: 1, failed: 1, failedPhotos: 1 });
    expect(store.listFinished().map(({ id }) => store.imagesOf(id))).toEqual([['media/b.jpg']]);
  });

  it('adds nothing a second time, and keeps what was changed in Draf', async () => {
    const { db, store } = phone();
    await start(store, [ROW]);
    db.runSync("UPDATE runs SET name = 'Eigen naam'", []);
    const before = everything(db);
    expect(chosen(store, [ROW])).toEqual([]);
    expect(await start(store, [ROW])).toEqual({ added: 0, failed: 0, failedPhotos: 0 });
    expect(everything(db)).toEqual(before);
  });
});

it('brings back a deleted activity, and adds the new ones of a newer export', async () => {
  const { store } = phone();
  await start(store, [{ id: '1' }, { id: '2' }]);
  store.deleteRun('strava-1');
  expect(await start(store, [{ id: '1' }, { id: '2' }, { id: '3' }])).toMatchObject({ added: 2 });
  expect(store.listFinished()).toHaveLength(3);
});

it('gives the storage back after cancelling, and counts the room that stays', async () => {
  const { db, store } = phone();
  own(store);
  const size = () => (db.getAllSync<{ page_count: number }>('PRAGMA page_count', [])[0]!).page_count;
  const before = size();
  const rows = Array.from({ length: 5 }, (_, i) => ({ id: `${i}`, file: 'activities/1.gpx', elapsed: '90000' }));
  const route = readGpx(gpxOf([points(0, 40_000)]));
  const files = { route: async () => route };
  let asked = 0;
  let largest = 0;
  await expect(start(store, rows, files, () => { largest = Math.max(largest, size()); return ++asked === 6; })).rejects.toEqual(new StravaError('cancelled'));
  expect(largest).toBeGreaterThan(before + 2560);
  expect(size()).toBeLessThan(before + 10);
  expect(store.reusableSpace()).toBeLessThan(100_000);
  // A little room stays, and is counted.
  await start(store, rows.slice(0, 1), files);
  store.deleteRun('strava-0');
  store.shrink();
  expect(store.reusableSpace()).toBeGreaterThan(1_000_000);
});

describe('nothing is added when the import', () => {
  const rows = [1, 2, 3].map((n) => ({ ...ROW, id: `${n}`, date: `${n} dec 2026, 08:00:00` }));

  it.each([1, 2, 3, 5, 8, 10])('is cancelled at question %i', async (n) => {
    const { db, store } = phone();
    own(store);
    const before = everything(db);
    let asked = 0;
    await expect(start(store, rows, {}, () => ++asked === n)).rejects.toEqual(new StravaError('cancelled'));
    expect(everything(db)).toEqual(before);
  });

  it.each(['addRestored', 'addRestoredImages', 'commitRestored'] as const)('finds the storage full in %s', async (name) => {
    const { db, store } = phone();
    own(store);
    const before = everything(db);
    const real = store[name] as (...input: unknown[]) => void;
    let calls = 0;
    vi.spyOn(store, name).mockImplementation((...input: unknown[]) => {
      if (++calls === (name === 'commitRestored' ? 1 : 2)) throw new Error('disk full');
      real(...input);
    });
    await expect(start(store, rows)).rejects.toEqual(new StravaError('noSpace'));
    expect(everything(db)).toEqual(before);
  });

  it('cannot read the zip any more', async () => {
    const { db, store } = phone();
    const before = everything(db);
    await expect(start(store, rows, { photo: async () => { throw new StravaError('unreadable'); } })).rejects.toEqual(new StravaError('unreadable'));
    expect(everything(db)).toEqual(before);
  });

  it('is cut off by Android: hidden, and removed after the next start', async () => {
    const { db, store } = phone();
    own(store);
    const before = everything(db);
    const many = Array.from({ length: 101 }, (_, i) => ({ id: `${i}`, file: 'activities/1.gpx', gear: 'Merk', tags: 'race' }));
    // The process stops at the last moment, so nothing cleans up.
    vi.spyOn(store, 'commitRestored').mockImplementation(() => { throw new Error('killed'); });
    let isFirst = true;
    vi.spyOn(store, 'discardNext').mockImplementation(() => { if (isFirst) { isFirst = false; return false; } throw new Error('killed'); });
    await expect(start(store, many)).rejects.toThrow();
    expect(store.listFinished()).toHaveLength(1);
    expect(store.listGear()).toEqual([]);

    // Too many to remove before the first screen.
    const next = createSqlRunStore(db);
    expect(next.listFinished()).toHaveLength(1);
    expect(db.getAllSync('SELECT * FROM restoring', [])).toHaveLength(101);
    let pauses = 0;
    await discardSlowly(next, async () => { pauses++; });
    expect(pauses).toBe(101);
    expect(everything(db)).toEqual(before);
  });
});
