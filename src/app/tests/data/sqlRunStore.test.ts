import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createController } from '../../src/core/controller';
import type { RunStore } from '../../src/core/ports';
import { reduce } from '../../src/core/recorder';
import { createSqlRunStore } from '../../src/data/sqlRunStore';
import { FakeSource } from '../support/fakes';
import { fixAt, newRun, T0 } from '../support/fixtures';
import { openDb, type TestDb } from '../support/nodeSqlite';

let folder: string;
let db: TestDb;
let store: ReturnType<typeof createSqlRunStore>;
const open = () => {
  db = openDb(join(folder, 'runs.db'));
  store = createSqlRunStore(db);
};
const reopen = () => { db.close(); open(); };
const value = (sql: string) => Object.values(db.getAllSync<Record<string, unknown>>(sql, [])[0]!)[0];
const totals = { elapsedMs: 7000, distanceM: 16.25, pointCount: 5 };

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'draf-store-'));
  open();
});
afterEach(() => {
  db.close();
  rmSync(folder, { recursive: true, force: true });
});

describe('schema', () => {
  it('survives power loss: WAL with synchronous=FULL on every connection', () => {
    for (let i = 0; i < 2; i++) {
      expect(value('PRAGMA journal_mode')).toBe('wal');
      expect(value('PRAGMA synchronous')).toBe(2);
      reopen();
    }
  });

  it('has a version, and opening it again keeps the data', () => {
    expect(value('PRAGMA user_version')).toBeGreaterThan(0);
    store.createRun(newRun());
    store.appendFix('run-1', 0, fixAt(1000, 0));
    reopen();
    expect(store.loadRun('run-1')!.segments[0]!.fixes).toEqual([fixAt(1000, 0)]);
  });
});

describe('a run', () => {
  it('is empty at first', () => {
    expect([store.loadUnfinished(), store.loadRun('nope'), store.listFinished()]).toEqual([null, null, []]);
  });

  it('starts recording with segment 0 open', () => {
    store.createRun(newRun());
    expect(store.loadUnfinished()).toMatchObject({
      run: { ...newRun(), status: 'recording', endedAt: null },
      segments: [{ seq: 0, startedAt: T0, endedAt: null, fixes: [] }],
    });
  });

  it('gives back every field of a fix exactly, null included', () => {
    const fixes = [
      { t: T0 + 1, lat: -45.123456789012, lon: 1e-7, alt: 52.25, mslAlt: 7.125, acc: 3.9 },
      { t: T0 + 2, lat: 0, lon: -179.99999999, alt: null, mslAlt: null, acc: null },
      { t: T0 + 3, lat: 1, lon: 2, alt: 0, mslAlt: 0, acc: 0 },
    ];
    store.createRun(newRun());
    fixes.forEach((f) => store.appendFix('run-1', 0, f));
    expect(store.loadUnfinished()!.segments[0]!.fixes).toEqual(fixes);
  });

  it('ignores the same time in a segment and keeps the first fix', () => {
    store.createRun(newRun());
    store.appendFix('run-1', 0, fixAt(1000, 0));
    store.appendFix('run-1', 0, fixAt(1000, 99));
    expect(store.loadRun('run-1')!.segments[0]!.fixes).toEqual([fixAt(1000, 0)]);
  });

  it('pauses, resumes and finishes', () => {
    store.createRun(newRun());
    store.appendFix('run-1', 0, fixAt(1000, 0));
    store.pause('run-1', T0 + 5000);
    expect(store.loadUnfinished()).toMatchObject({ run: { status: 'paused' }, segments: [{ endedAt: T0 + 5000 }] });
    store.resume('run-1', 1, T0 + 9000);
    store.appendFix('run-1', 1, fixAt(9500, 0));
    expect(store.loadUnfinished()!.run.status).toBe('recording');
    store.pause('run-1', T0 + 11_000);
    store.finish('run-1', T0 + 20_000, totals);

    expect(store.loadUnfinished()).toBeNull();
    expect(store.loadRun('run-1')).toEqual({
      run: { ...newRun(), ...totals, status: 'finished', endedAt: T0 + 20_000, movingS: null, name: null, description: null, labels: [] },
      segments: [
        { seq: 0, startedAt: T0, endedAt: T0 + 5000, fixes: [fixAt(1000, 0)] },
        { seq: 1, startedAt: T0 + 9000, endedAt: T0 + 11_000, fixes: [fixAt(9500, 0)] },
      ],
    });
  });

  it('returns segments by number and fixes by time, also beyond nine segments', () => {
    store.createRun(newRun());
    for (let seq = 1; seq <= 11; seq++) {
      store.pause('run-1', T0 + seq * 100);
      store.resume('run-1', seq, T0 + seq * 100 + 50);
    }
    store.appendFix('run-1', 11, fixAt(9000, 0));
    store.appendFix('run-1', 11, fixAt(8000, 0)); // a retried fix
    const { segments } = store.loadRun('run-1')!;
    expect(segments.map((s) => s.seq)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(segments[11]!.fixes.map((f) => f.t)).toEqual([T0 + 8000, T0 + 9000]);
  });

  it('lists finished runs only, newest first, and keeps runs apart', () => {
    [1, 3, 2].forEach((n) => {
      const id = `run-${n}'; --`;
      store.createRun(newRun({ id, startedAt: T0 + n }));
      store.appendFix(id, 0, fixAt(n * 1000, 0));
      store.pause(id, T0 + 9000);
      store.finish(id, T0 + 9000, { ...totals, pointCount: n });
    });
    store.createRun(newRun({ id: 'open', startedAt: T0 + 99 }));
    expect(store.listFinished().map((r) => r.pointCount)).toEqual([3, 2, 1]);
    expect(store.listFinished()[0]).toEqual({
      ...newRun({ id: "run-3'; --", startedAt: T0 + 3 }), ...totals, pointCount: 3, status: 'finished', endedAt: T0 + 9000, movingS: null, name: null, description: null, labels: [] });
    expect(store.loadRun("run-2'; --")!.segments[0]!.fixes).toEqual([fixAt(2000, 0)]);
    expect(store.loadUnfinished()!.run.id).toBe('open');
  });
});

describe('the name of a run', () => {
  beforeEach(() => {
    store.createRun(newRun());
    store.pause('run-1', T0 + 9000);
    store.finish('run-1', T0 + 9000, totals);
  });

  const rename = (name: string | null, id = 'run-1') => store.editRun(id, { type: 'road', name, description: null, labels: [], gear: null }, null, T0);

  it('is stored, and can be taken away again', () => {
    rename("Hills'; --");
    expect([store.listFinished()[0]!.name, store.loadRun('run-1')!.run.name]).toEqual(["Hills'; --", "Hills'; --"]);
    rename(null);
    expect(store.listFinished()[0]!.name).toBeNull();
  });

  it('is refused for a run that is not there', () => {
    expect(() => rename('x', 'run-9')).toThrow('run_not_found');
  });

  it('does not make the run missing from the export', () => {
    store.confirmBackup(['run-1'], T0);
    const before = store.backupState();
    rename('Hills');
    expect([before.missing, store.backupState()]).toEqual([0, before]);
  });
});

describe('a segment that is still open', () => {
  // Happens when closing it at recovery failed. The store must then end it where the state machine does.
  it.each([
    ['normal clocks', [1000, 2000, 60_000], 60_000],
    ['phone clock 5 minutes ahead', [2000 - 300_000, 62_000 - 300_000], 60_000],
    ['phone clock 1 hour ahead', [2000 - 3_600_000, 62_000 - 3_600_000], 60_000],
    ['phone clock 5 s ahead: the later of the two', [-3000, 57_000], 60_000],
    ['no fixes', [], 0],
  ])('ends as the contract says: %s', (_, times, end) => {
    for (const how of ['resume', 'finish'] as const) {
      const id = `run-${how}`;
      store.createRun(newRun({ id }));
      times.forEach((ms) => store.appendFix(id, 0, fixAt(ms, 0)));
      const recovered = reduce({ phase: 'idle' }, { type: 'RECOVER', data: store.loadUnfinished()! });
      if (how === 'resume') store.resume(id, 1, T0 + 900_000);
      else store.finish(id, T0 + 900_000, totals);
      const { endedAt } = store.loadRun(id)!.segments[0]!;
      expect(endedAt).toBe(T0 + end);
      expect(recovered).toMatchObject({ segments: [{ endedAt }], interruptedAt: endedAt });
      if (how === 'resume') store.finish(id, T0 + 900_000, totals);
    }
  });
});

describe('failures', () => {
  const failOn = (event: string) => db.execSync(
    `CREATE TRIGGER fail_now BEFORE ${event} BEGIN SELECT RAISE(ABORT, 'disk full'); END`);

  it.each(['INSERT ON runs', 'INSERT ON segments'])('createRun is all or nothing (%s fails)', (event) => {
    failOn(event);
    expect(() => store.createRun(newRun())).toThrow();
    expect(store.loadRun('run-1')).toBeNull();
    expect(value('SELECT count(*) FROM segments')).toBe(0);
  });

  it.each([
    ['pause', 'UPDATE ON runs'], ['pause', 'UPDATE ON segments'],
    ['resume', 'UPDATE ON runs'], ['resume', 'INSERT ON segments'],
    ['finish', 'UPDATE ON runs'],
  ])('%s is all or nothing (%s fails)', (action, event) => {
    store.createRun(newRun());
    if (action !== 'pause') store.pause('run-1', T0 + 1000);
    const before = store.loadRun('run-1');
    const act = () => {
      if (action === 'pause') store.pause('run-1', T0 + 2000);
      else if (action === 'resume') store.resume('run-1', 1, T0 + 2000);
      else store.finish('run-1', T0 + 2000, totals);
    };
    failOn(event);
    expect(act).toThrow();
    expect(store.loadRun('run-1')).toEqual(before);
    db.execSync('DROP TRIGGER fail_now');
    act();
    expect(store.loadRun('run-1')).not.toEqual(before);
  });

  it('refuses a second run with the same id and keeps the first', () => {
    store.createRun(newRun());
    expect(() => store.createRun(newRun({ startedAt: T0 + 5 }))).toThrow();
    expect(store.loadRun('run-1')!.run.startedAt).toBe(T0);
  });

  it('never has two unfinished runs', () => {
    store.createRun(newRun());
    expect(() => store.createRun(newRun({ id: 'run-2' }))).toThrow();
    expect(store.loadUnfinished()!.run.id).toBe('run-1');
    expect(store.loadRun('run-2')).toBeNull();
  });

  it('gives the live distance back after every fix, also in the middle of a lasting jump', async () => {
    const source = new FakeSource();
    const controller = createController({ store, source, now: () => T0, newRun: (type) => newRun({ type }) });
    await controller.start('road', null);
    const metres = [-300, 3, 6, 9, 12, 15, 18, 418, 421, 424, 21, 430, 433, 436, 439, 442, 445];
    metres.forEach((m, s) => {
      source.emit(fixAt(s * 1000, m));
      const live = controller.view().state;
      const recovered = reduce({ phase: 'idle' }, { type: 'RECOVER', data: store.loadUnfinished()! });
      if (live.phase === 'idle' || recovered.phase === 'idle') throw new Error('expected an active run');
      expect(recovered.distanceM).toBeCloseTo(live.distanceM, 9);
      expect(recovered.pointCount).toBe(s + 1);
    });
    const { state } = controller.view();
    // 3 to 15 to 18 to 21, then 430 to 442 to 445.
    expect(state).toMatchObject({ distanceM: expect.closeTo(33, 1) });
  });

  it('loses no fix when storage really fills up during a run and is freed later', async () => {
    const source = new FakeSource();
    let now = T0;
    const controller = createController({ store, source, now: () => now, newRun: (type) => newRun({ type }) });
    await controller.start('road', null);
    db.execSync(`PRAGMA max_page_count = ${value('PRAGMA page_count')}`);
    let n = 0;
    while (!controller.view().saveFailed && n < 2000) source.emit(fixAt(++n * 1000, n * 3.5));
    expect(controller.view().saveFailed).toBe(true); // SQLite reported "database or disk is full"
    for (let i = 0; i < 20; i++) source.emit(fixAt(++n * 1000, n * 3.5));
    db.execSync('PRAGMA max_page_count = 100000');
    source.emit(fixAt(++n * 1000, n * 3.5));
    now = T0 + n * 1000;
    await controller.pause();
    await controller.stop();

    reopen();
    const run = store.loadRun('run-1')!;
    expect(run.segments[0]!.fixes.map((f) => f.t)).toEqual(Array.from({ length: n }, (_, i) => T0 + (i + 1) * 1000));
    expect(run.run).toMatchObject({ status: 'finished', pointCount: n, elapsedMs: n * 1000 });
  });
});
