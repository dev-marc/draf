import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openActivity } from '../../src/core/activity';
import { openBackup, restoreBackup, serializeRun, writeBackup } from '../../src/core/backup';
import { writeGpx } from '../../src/core/gpx';
import { cutAt, planTrim, snapEnd, splitPoints, timelineOf, trimActivity } from '../../src/core/trimEnd';
import type { Fix } from '../../src/core/types';
import { createSqlRunStore } from '../../src/data/sqlRunStore';
import { FakeZip } from '../support/fakeZip';
import { fixAt, newRun, runData, T0 } from '../support/fixtures';
import { openDb, type TestDb } from '../support/nodeSqlite';

const HOUR = 3_600_000;
let db: TestDb;
let store: ReturnType<typeof createSqlRunStore>;
beforeEach(() => {
  db = openDb(':memory:');
  store = createSqlRunStore(db);
});
afterEach(() => db.close());

/** 100 s at 3 m/s, a pause of 60 s, 100 s more, a pause of 60 s, and 50.4 s more. `ahead` is how far the phone clock is ahead of GPS. */
function addRun(id = 'run-1', ahead = 0, at = T0) {
  store.createRun(newRun({ id, startedAt: at + ahead }));
  const part = (seq: number, from: number, seconds: number, metres: number) => {
    for (let i = 0; i <= seconds; i++) store.appendFix(id, seq, { ...fixAt(0, metres + i * 3), t: at + from + i * 1000 });
  };
  part(0, 0, 100, 0);
  store.pause(id, at + 100_000 + ahead);
  store.resume(id, 1, at + 160_000 + ahead);
  part(1, 160_000, 100, 300);
  store.pause(id, at + 260_000 + ahead);
  store.resume(id, 2, at + 320_000 + ahead);
  part(2, 320_000, 50, 600);
  store.pause(id, at + 370_400 + ahead);
  store.finish(id, at + 370_400 + ahead, { elapsedMs: 250_400, distanceM: 750, pointCount: 253 });
}
function trim(ms: number, id = 'run-1') {
  const activity = openActivity(store, id)!;
  const data = store.loadRun(id)!;
  return trimActivity(store, activity, planTrim(data, timelineOf(data), ms), T0 + HOUR);
}
const rows = (table: string, id = 'run-1') => db.getAllSync<Record<string, number>>(`SELECT * FROM ${table} WHERE ${table === 'runs' ? 'id' : 'run_id'} = ?`, [id]);
const everything = () => ['runs', 'segments', 'fixes', 'cloud_files'].map((table) => db.getAllSync(`SELECT * FROM ${table} ORDER BY 1, 2, 3`, []));

describe('trimming', () => {
  // [recorded time, segments, last fix in seconds after the start, new end in seconds after the start, distance]
  it.each([
    ['in the first segment', 40_000, 1, 40, 40, 120],
    ['at a pause', 100_000, 1, 100, 100, 300],
    ['just after a pause', 101_000, 2, 161, 161, 303],
    ['in a later segment', 230_000, 3, 350, 350, 690],
  ])('%s deletes everything after it', (_, ms, segments, lastS, endS, metres) => {
    addRun('run-0', 0, T0 - HOUR);
    const other = store.loadRun('run-0');
    addRun();
    const before = store.loadRun('run-1')!;
    trim(ms);
    const { run, segments: left } = store.loadRun('run-1')!;
    expect(left).toHaveLength(segments);
    expect(left.at(-1)!.endedAt).toBe(T0 + endS * 1000);
    const fixes = left.flatMap((segment) => segment.fixes);
    expect(fixes).toEqual(before.segments.flatMap((segment) => segment.fixes).filter(({ t }) => t <= T0 + lastS * 1000));
    expect(fixes.at(-1)!.t).toBe(T0 + lastS * 1000);
    expect([rows('fixes').length, rows('segments').length]).toEqual([fixes.length, segments]);
    expect(run).toMatchObject({ elapsedMs: ms, endedAt: T0 + endS * 1000, pointCount: fixes.length, startedAt: T0 });
    expect(Math.abs(run.distanceM - metres)).toBeLessThan(4);
    expect(store.loadRun('run-0')).toEqual(other);
  });

  it.each([HOUR, -HOUR, 700, -700])('works when the phone clock is %d ms ahead of GPS', (ahead) => {
    addRun('run-1', ahead);
    trim(130_000);
    const { run, segments } = store.loadRun('run-1')!;
    expect(run.endedAt).toBe(T0 + 190_000 + ahead);
    expect(Math.abs(segments[1]!.fixes.at(-1)!.t - (T0 + 190_000))).toBeLessThanOrEqual(1000);
    expect(segments[0]!.fixes).toHaveLength(101);
  });

  it.each([[0, 0], [HOUR, 0], [-HOUR, 0], [-HOUR, 2000]])('works with the clock %d ms ahead when GPS was gone at the end and came %d ms late', (ahead, late) => {
    store.createRun(newRun({ startedAt: T0 + ahead }));
    for (let i = late / 1000; i <= 1800; i++) store.appendFix('run-1', 0, fixAt(i * 1000, i * 3));
    // As in the app: Stop is only there in a pause.
    store.pause('run-1', T0 + ahead + 70 * 60_000);
    store.finish('run-1', T0 + ahead + 70 * 60_000, { elapsedMs: 70 * 60_000, distanceM: 5400, pointCount: 1801 });
    trim(20 * 60_000);
    const [segment] = store.loadRun('run-1')!.segments;
    expect(segment!.endedAt).toBe(T0 + ahead + 20 * 60_000);
    expect(segment!.fixes.at(-1)!.t).toBe(T0 + 20 * 60_000 + (ahead < 0 ? late : 0));
  });

  it('does not take a late first fix for a clock that differs', () => {
    const fixes = Array.from({ length: 41 }, (_, i) => fixAt(30_000 + i * 1000, i * 3));
    const timeline = timelineOf(runData('finished', [{ startedAt: T0, endedAt: T0 + 69_700, fixes }]));
    expect(cutAt(timeline, 50_000).lastT).toBe(T0 + 50_000);
  });

  it('gives the same activity as opening it afterwards, and can be repeated', () => {
    addRun();
    store.editRun('run-1', { type: 'road', name: 'Hills', description: 'Windy', labels: ['draf:race'], gear: null }, null, T0);
    store.saveImages('run-1', ['a']);
    store.saveTrimExtra('run-1', { start: 0.1, finish: 0.2 });
    for (const ms of [180_000, 60_000]) {
      const trimmed = trim(ms);
      expect(openActivity(store, 'run-1')).toEqual(trimmed);
      expect(trimmed).toMatchObject({ failed: false, images: ['a'], run: { name: 'Hills', description: 'Windy', labels: ['draf:race'], elapsedMs: ms } });
      expect(store.listFinished()).toEqual([trimmed.run]);
    }
    expect(store.trimExtra('run-1')).toEqual({ start: 0.1, finish: 0.2 });
    expect(store.nextUnanalyzed()).toBeNull();
  });

  it('leaves nothing of the end in a GPX file, an export or what goes to the cloud', async () => {
    addRun();
    trim(100_000);
    const data = store.loadRun('run-1')!;
    const zip = new FakeZip();
    await writeBackup(store, zip, () => {}, () => []);
    const texts = [writeGpx(data, 'Name', []), serializeRun(data), ...zip.content.values()];
    expect(texts.length).toBeGreaterThan(3);
    // The first fix after the new end, as a time in both notations.
    const gone = T0 + 160_000;
    for (const text of texts) {
      expect(text).not.toContain(String(gone));
      expect(text).not.toContain(new Date(gone).toISOString().slice(0, 19));
    }
    const other = createSqlRunStore(openDb(':memory:'));
    expect(await restoreBackup(other, (await openBackup(zip, 'right'))!, () => {})).toMatchObject({ added: 1, failed: 0 });
    expect(other.loadRun('run-1')!.segments).toEqual(data.segments);
  });

  it('counts as not in an export, and is uploaded again', () => {
    addRun();
    store.confirmBackup(['run-1'], T0);
    const { id } = store.addCloudBackup({ id: 'backup', accessKey: 'key', role: 'current' });
    store.noteWaiting(id, T0);
    store.saveCloudFile(id, 'run-1', 'uploaded', T0);
    trim(100_000);
    expect(store.isBackedUp('run-1')).toBe(false);
    expect(store.nextCloudFile(id)).toEqual({ runId: 'run-1', task: 'replace' });
  });

  it.each([
    ['segments', 'DELETE ON segments'], ['the end of a segment', 'UPDATE ON segments'], ['the run', 'UPDATE ON runs'], ['the cloud file', 'UPDATE ON cloud_files'],
  ])('changes nothing when saving %s fails, and can try again', (_, event) => {
    addRun();
    const { id } = store.addCloudBackup({ id: 'backup', accessKey: 'key', role: 'current' });
    store.noteWaiting(id, T0);
    openActivity(store, 'run-1');
    const before = everything();
    db.execSync(`CREATE TRIGGER full BEFORE ${event} BEGIN SELECT RAISE(ABORT, 'disk full'); END`);
    expect(() => trim(50_000)).toThrow('disk full');
    expect(everything()).toEqual(before);
    db.execSync('DROP TRIGGER full');
    trim(50_000);
    expect(rows('segments')).toHaveLength(1);
  });

  it('never trims a run that is being recorded, or that is gone', () => {
    store.createRun(newRun());
    const figures = { elapsedMs: 0, distanceM: 0, movingS: 0, pointCount: 0 };
    for (const id of ['run-1', 'nope']) expect(() => store.trimRun(id, { segment: 0, endedAt: T0, lastT: null }, figures, T0)).toThrow('run_not_found');
  });
});

describe('the places that can be chosen', () => {
  const line = (...fixes: Fix[]) => timelineOf(runData('finished', [{ startedAt: T0, endedAt: T0 + 60_400, fixes }]));

  it('are whole seconds, from the second usable point until the end', () => {
    const timeline = line(fixAt(500, 0), fixAt(3000, 5, { acc: 80 }), fixAt(7200, 10), fixAt(60_000, 100));
    expect([timeline.minMs, timeline.totalMs]).toEqual([8000, 60_400]);
    expect([-5, 0, 7999, 20_400, 59_300, 59_500, 60_399, 99_999].map((ms) => snapEnd(timeline, ms))).toEqual([8000, 8000, 8000, 20_000, 59_000, 60_400, 60_400, 60_400]);
  });

  it('are only the end when fewer than two points would stay', () => {
    for (const timeline of [line(), line(fixAt(0, 0)), line(fixAt(0, 0), fixAt(60_200, 5))]) {
      expect([timeline.minMs, snapEnd(timeline, 0)]).toEqual([60_400, 60_400]);
    }
  });

  it('count the time as the recorder does when the clock was set back', () => {
    const timeline = timelineOf(runData('finished', [
      { startedAt: T0, endedAt: T0 - 5000, fixes: [fixAt(0, 0), fixAt(1000, 3)] }, { startedAt: T0 + 9000, endedAt: T0 + 19_000, fixes: [fixAt(9000, 6)] },
    ]));
    expect(timeline.totalMs).toBe(10_000);
    expect(cutAt(timeline, 10_000)).toEqual({ segment: 1, endedAt: T0 + 19_000, lastT: T0 + 9000 });
  });

  it('keep a segment in which no point stays', () => {
    addRun();
    const data = store.loadRun('run-1')!;
    data.segments[1]!.fixes.splice(0, 20);
    expect(cutAt(timelineOf(data), 105_000)).toEqual({ segment: 1, endedAt: T0 + 165_000, lastT: null });
    expect(planTrim(data, timelineOf(data), 105_000)).toMatchObject({ pointCount: 101, elapsedMs: 105_000 });
  });
});

describe('the drawing', () => {
  const split = (ms: number) => {
    const { analysis } = openActivity(store, 'run-1')!;
    const timeline = timelineOf(store.loadRun('run-1')!);
    return { points: analysis!.points, ...splitPoints(analysis!, timeline, cutAt(timeline, ms)) };
  };

  it('has every point once, and joins both parts only within a segment', () => {
    addRun();
    const { points, kept, gone } = split(40_000);
    expect([kept.length, gone[0]]).toEqual([41, kept.at(-1)]);
    expect([...kept, ...gone.slice(1)]).toEqual(points);
    const atPause = split(100_000);
    expect([...atPause.kept, ...atPause.gone]).toEqual(points);
    expect(atPause.gone[0]!.segment).toBe(1);
    expect(split(250_400)).toMatchObject({ kept: points, gone: [] });
  });
});
