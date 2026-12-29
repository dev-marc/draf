import { describe, expect, it, vi } from 'vitest';
import { createController, STORAGE_UNAVAILABLE } from '../../src/core/controller';
import { fixAt, newRun, runData, T0 } from '../support/fixtures';
import { FakeSource, FakeStore } from '../support/fakes';

type Delays = ConstructorParameters<typeof FakeSource>[1];

function setup(delays: Delays = {}) {
  const journal: string[] = [];
  const store = new FakeStore(journal);
  const source = new FakeSource(journal, delays);
  const clock = { now: T0 };
  const controller = createController({ store, source, now: () => clock.now, newRun: (type) => newRun({ type }) });
  /** Whether the action resolved. */
  const attempt = async (action: 'start' | 'pause' | 'resume' | 'stop' | 'recover', atMs = clock.now - T0) => {
    clock.now = T0 + atMs;
    return (action === 'start' ? controller.start('road', null) : controller[action]()).then(() => true, () => false);
  };
  const phase = () => controller.view().state.phase;
  const status = () => store.runs.get('run-1')?.run.status;
  return { journal, store, source, clock, controller, attempt, phase, status };
}

const started = async (delays?: Delays) => {
  const s = setup(delays);
  await s.controller.start('road', null);
  s.journal.length = 0;
  return s;
};

describe('the totals in the notification', () => {
  it('change at most every five seconds, with new positions only', async () => {
    const { source, clock } = await started();
    expect(source.totals).toEqual({ distanceM: 0, elapsedMs: 0 });
    for (let s = 1; s <= 12; s++) {
      clock.now = T0 + s * 1000;
      source.emit(fixAt(s * 1000, s * 3));
    }
    expect(source.shown.map((totals) => totals.elapsedMs)).toEqual([5000, 10_000]);
    expect(source.shown[1]!.distanceM).toBeGreaterThan(source.shown[0]!.distanceM);
    clock.now = T0 + 60_000;
    expect(source.shown).toHaveLength(2);
  });

  it('change at once with pause and resume, and never after a pause or stop', async () => {
    const { source, clock, attempt } = await started();
    await attempt('pause', 7000);
    expect(source.totals!.elapsedMs).toBe(7000);
    clock.now = T0 + 20_000;
    source.emit(fixAt(20_000, 60));
    await attempt('resume', 30_000);
    expect(source.totals!.elapsedMs).toBe(7000);
    await attempt('pause', 31_000);
    await attempt('stop', 32_000);
    source.emit(fixAt(60_000, 90));
    expect(source.shown).toEqual([]);
  });

  it('go on when the clock is set back', async () => {
    const { source, clock } = await started();
    clock.now = T0 - 3_600_000;
    source.emit(fixAt(1000, 3));
    expect(source.shown).toHaveLength(1);
  });
});

describe('order of work', () => {
  it('starts GPS before it creates the run', async () => {
    const { journal, controller, phase, status } = setup();
    await controller.start('road', null);
    expect(journal).toEqual(['source.start', 'store.createRun']);
    expect(phase()).toBe('recording');
    expect(status()).toBe('recording');
  });

  it('writes pause and stop to the store before it touches GPS', async () => {
    const { journal, attempt, phase, status, source } = await started();
    await attempt('pause', 5000);
    expect(journal).toEqual(['store.pause', 'source.pause']);
    expect(phase()).toBe('paused');
    await attempt('stop', 9000);
    expect(journal.slice(2)).toEqual(['store.finish', 'source.stop']);
    expect([phase(), status()]).toEqual(['idle', 'finished']);
    expect(source.session).toBe(false);
  });

  it('has written each transition by the time listeners hear of it', async () => {
    const { controller, attempt, phase, status } = setup();
    const seen = new Set<string>();
    controller.subscribe(() => seen.add(`${phase()}/${status()}`));
    await attempt('start');
    await attempt('pause', 1000);
    await attempt('resume', 2000);
    await attempt('pause', 3000);
    await attempt('stop', 4000);
    for (const pair of seen)
      expect(['idle/undefined', 'recording/recording', 'paused/paused', 'idle/finished']).toContain(pair);
    expect(seen).toContain('paused/paused');
    expect(seen).toContain('idle/finished');
  });

  it('stores a fix synchronously, then tells listeners, until they unsubscribe', async () => {
    const { controller, source, store } = await started();
    const listener = vi.fn(() => expect(store.times()).toEqual([[T0 + 1000]]));
    const unsubscribe = controller.subscribe(listener);
    source.emit(fixAt(1000, 0));
    expect(listener).toHaveBeenCalled();
    listener.mockClear();
    unsubscribe();
    source.emit(fixAt(2000, 0));
    expect(listener).not.toHaveBeenCalled();
    expect(store.times()).toEqual([[T0 + 1000, T0 + 2000]]);
  });
});

describe('a complete run', () => {
  it('saves segments, all accepted fixes and the totals', async () => {
    const { source, attempt, store } = await started();
    [fixAt(0, 0), fixAt(1000, 5), fixAt(1000, 6), fixAt(2000, 10, { acc: 50 }), fixAt(3000, 12)].forEach((f) => source.emit(f));
    await attempt('pause', 4000);
    await attempt('resume', 60_000);
    [fixAt(61_000, 200), fixAt(62_000, 204)].forEach((f) => source.emit(f));
    await attempt('pause', 63_000);
    await attempt('stop', 90_000);

    const [summary] = store.listFinished();
    expect(summary).toMatchObject({ endedAt: T0 + 90_000, elapsedMs: 7000, pointCount: 5 });
    expect(summary!.distanceM).toBeCloseTo(16, 1);
    expect(store.times()).toEqual([[0, 1000, 2000, 3000], [61_000, 62_000]].map((s) => s.map((t) => T0 + t)));
  });
});

describe('ignored actions and late fixes', () => {
  it('does nothing when idle', async () => {
    const { attempt, journal, phase } = setup();
    for (const action of ['pause', 'resume', 'stop'] as const) await attempt(action);
    expect(journal.filter((j) => j.startsWith('store.'))).toEqual([]);
    expect(phase()).toBe('idle');
  });

  it('does not stop, start again or resume while recording', async () => {
    const { attempt, journal, phase, source } = await started();
    for (const action of ['stop', 'start', 'resume'] as const) await attempt(action, 1000);
    expect(journal).toEqual([]);
    expect(phase()).toBe('recording');
    expect(source.active).toBe(true);
  });

  it('turns a double tap into one transition', async () => {
    const { controller, journal, clock } = setup();
    await Promise.allSettled([controller.start('road', null), controller.start('road', null)]);
    clock.now = T0 + 1000;
    await Promise.allSettled([controller.pause(), controller.pause()]);
    clock.now = T0 + 2000;
    await Promise.allSettled([controller.stop(), controller.stop()]);
    const count = (name: string) => journal.filter((j) => j === name).length;
    expect(['store.createRun', 'store.pause', 'store.finish'].map(count)).toEqual([1, 1, 1]);
  });

  it('drops fixes that arrive before the run exists, while paused and after stopping', async () => {
    const { controller, source, store, attempt } = setup({ start: 5 });
    const starting = controller.start('road', null);
    source.emitLate(fixAt(100, 0));
    await starting;
    await attempt('pause', 1000);
    source.emitLate(fixAt(1100, 0));
    await attempt('stop', 2000);
    source.emitLate(fixAt(2100, 0));
    expect(store.times()).toEqual([[]]);
  });

  it('leaves GPS in the state the screen shows when pause and resume follow each other quickly', async () => {
    const { controller, clock, source, phase } = await started({ pause: 20, resume: 1 });
    clock.now = T0 + 1000;
    const pausing = controller.pause();
    clock.now = T0 + 1100;
    await Promise.allSettled([pausing, controller.resume()]);
    expect(source.active).toBe(phase() === 'recording');
  });
});

describe('failed inserts', () => {
  it('keeps the fixes, says so, and stores them in order with the next fix', async () => {
    const { source, store, controller } = await started();
    source.emit(fixAt(1000, 0));
    store.failing.add('appendFix');
    source.emit(fixAt(2000, 5));
    source.emit(fixAt(3000, 10));
    expect(controller.view().saveFailed).toBe(true);
    expect(store.times()).toEqual([[T0 + 1000]]);
    store.failing.clear();
    source.emit(fixAt(4000, 15));
    expect(store.times()).toEqual([[1000, 2000, 3000, 4000].map((t) => T0 + t)]);
    expect(controller.view().saveFailed).toBe(false);
  });

  it('stores them when the run is paused, without waiting for another fix', async () => {
    const { source, store, attempt } = await started();
    store.failing.add('appendFix');
    source.emit(fixAt(1000, 0));
    store.failing.clear();
    await attempt('pause', 2000);
    await attempt('stop', 3000);
    expect(store.times()).toEqual([[T0 + 1000]]);
  });

  it('puts them in their own segment when storage only works again after a pause', async () => {
    const { source, store, attempt } = await started();
    store.failing.add('appendFix');
    source.emit(fixAt(1000, 0));
    await attempt('pause', 2000);
    await attempt('resume', 3000);
    store.failing.clear();
    await attempt('pause', 3500); // needed if the first pause was refused
    await attempt('resume', 4000);
    source.emit(fixAt(5000, 0));
    await attempt('pause', 6000);
    await attempt('stop', 7000);
    expect(store.times()[0]).toEqual([T0 + 1000]);
    expect(store.times().flat()).toEqual([T0 + 1000, T0 + 5000]);
  });

  it('does not finish a run and silently lose fixes it could not store', async () => {
    const { source, store, attempt, controller, phase } = await started();
    store.failing.add('appendFix');
    source.emit(fixAt(1000, 0));
    await attempt('pause', 2000);
    await attempt('stop', 3000);
    expect(phase() === 'idle' && !controller.view().saveFailed).toBe(false);
    store.failing.clear();
    await attempt('pause', 4000);
    await attempt('stop', 5000);
    expect(store.times()).toEqual([[T0 + 1000]]);
  });
});

describe('failing transitions', () => {
  it('turns GPS off again and stays idle when the run cannot be created', async () => {
    const { store, source, attempt, phase, journal } = setup();
    store.failing.add('createRun');
    // The view has no "start failed" flag, so only a rejection can tell the screen.
    expect(await attempt('start')).toBe(false);
    expect(journal).toEqual(['source.start', 'store.createRun!', 'source.stop']);
    expect([phase(), source.session]).toEqual(['idle', false]);
    store.failing.clear();
    expect(await attempt('start')).toBe(true);
    expect(phase()).toBe('recording');
  });

  it('creates no run when GPS does not start, and can try again', async () => {
    const { store, source, attempt, phase } = setup();
    source.failing.add('start');
    expect(await attempt('start')).toBe(false);
    expect([phase(), store.runs.size]).toEqual(['idle', 0]);
    expect([source.session, source.shows]).toEqual([false, null]);
    source.failing.clear();
    await attempt('start');
    expect(phase()).toBe('recording');
  });

  it.each([
    ['pause', 'pause', 'recording', true],
    ['resume', 'resume', 'paused', false],
    ['stop', 'finish', 'paused', false],
  ] as const)('%s that cannot be saved changes nothing, is reported and can be repeated', async (action, write, before, gps) => {
    const { store, source, attempt, phase, controller, status } = await started();
    if (action !== 'pause') await attempt('pause', 1000);
    store.failing.add(write);
    const resolved = await attempt(action, 2000);
    expect(phase()).toBe(before);
    expect(status()).toBe(before);
    expect(source.session).toBe(true);
    expect(source.active).toBe(gps);
    expect(!resolved || controller.view().saveFailed).toBe(true);
    store.failing.clear();
    await attempt(action, 3000);
    expect(phase()).not.toBe(before);
  });

  it('keeps recording fixes after a pause that could not be saved', async () => {
    const { store, source, attempt } = await started();
    store.failing.add('pause');
    await attempt('pause', 1000);
    source.emit(fixAt(2000, 0));
    expect(store.times()).toEqual([[T0 + 2000]]);
  });

  it('still pauses and finishes the run when GPS does not respond', async () => {
    const { source, attempt, phase, status } = await started();
    source.failing.add('pause').add('stop');
    await attempt('pause', 1000);
    expect([phase(), status()]).toEqual(['paused', 'paused']);
    await attempt('stop', 2000);
    expect([phase(), status()]).toEqual(['idle', 'finished']);
  });

  it('reports a GPS error without ending the run, until fixes arrive again', async () => {
    const { source, controller, store, phase } = await started();
    source.error();
    expect(controller.view().gpsError).toBe(true);
    expect(phase()).toBe('recording');
    source.emit(fixAt(1000, 0));
    expect(controller.view().gpsError).toBe(false);
    expect(store.times()).toEqual([[T0 + 1000]]);
  });
});

describe('a failed resume', () => {
  const afterPause = async () => {
    const s = await started();
    await s.attempt('pause', 1000);
    return s;
  };
  const afterRecovery = async () => {
    const s = setup();
    s.store.runs.set('run-1', runData('paused', [{ startedAt: T0, endedAt: T0 + 1000, fixes: [] }]));
    await s.attempt('recover', 1000);
    return s;
  };

  it.each([
    ['GPS fails', afterPause, 'resume'],
    ['the store fails', afterPause, null],
    ['GPS fails, first resume after a recovery', afterRecovery, 'start'],
    ['the store fails, first resume after a recovery', afterRecovery, null],
  ] as const)('puts GPS back to paused, rejects and can be repeated: %s', async (_, prepare, command) => {
    const { store, source, attempt, phase, status } = await prepare();
    if (command) source.failing.add(command);
    else store.failing.add('resume');
    expect(await attempt('resume', 5000)).toBe(false);
    expect([phase(), status()]).toEqual(['paused', 'paused']);
    expect([source.active, source.shows]).toEqual([false, 'paused']);

    source.failing.clear();
    store.failing.clear();
    expect(await attempt('resume', 9000)).toBe(true);
    expect([phase(), status(), source.active, source.shows]).toEqual(['recording', 'recording', true, 'recording']);
    source.emit(fixAt(10_000, 0));
    expect(store.times()).toEqual([[], [T0 + 10_000]]);
  });
});

describe('the reason of a rejection', () => {
  const reason = (action: Promise<void>) => action.then(() => 'resolved', (e: Error) => e.message);

  it('tells a storage failure from a GPS failure when resuming', async () => {
    const { store, source, controller, attempt } = await started();
    await attempt('pause', 1000);
    store.failing.add('resume');
    expect(await reason(controller.resume())).toBe(STORAGE_UNAVAILABLE);
    expect(controller.view().saveFailed).toBe(true);
    store.failing.clear();
    source.failing.add('resume');
    expect(await reason(controller.resume())).toBe('resume failed');
  });

  it('is storage when starting while the unfinished run cannot be read', async () => {
    const { store, controller, journal, phase } = setup();
    store.loadUnfinished = () => { throw new Error('disk I/O error'); };
    await controller.recover();
    expect(await reason(controller.start('road', null))).toBe(STORAGE_UNAVAILABLE);
    expect(controller.view().saveFailed).toBe(true);
    expect(journal).not.toContain('store.createRun');
    expect(phase()).toBe('idle');
  });
});

describe('lastFixAt', () => {
  it.each([['ahead of', -3_600_000], ['behind', 3_600_000]])(
    'is the time of receipt, also with the phone clock %s GPS time', async (_, gpsOffset) => {
      const { controller, source, clock, attempt } = await started();
      const receive = (ms: number, t = ms + gpsOffset) => {
        clock.now = T0 + ms;
        source.emit(fixAt(t, 0));
        return controller.view().lastFixAt;
      };
      expect(controller.view().lastFixAt).toBeNull();
      receive(1000);
      expect(receive(2000)).toBe(T0 + 2000);
      expect(receive(3000, 2000 + gpsOffset)).toBe(T0 + 2000); // the same position again is not a new fix
      await attempt('pause', 4000);
      await attempt('resume', 5000);
      expect(controller.view().lastFixAt).toBeNull();
      receive(6000);
      expect(receive(7000)).toBe(T0 + 7000);
    });

  it('stays null for a dropped cached position', async () => {
    const { controller, source } = await started();
    source.emit(fixAt(-5000, 0));
    expect(controller.view().lastFixAt).toBeNull();
  });
});

describe('phone clock ahead of GPS time', () => {
  it.each([['5 minutes', 300_000], ['1 hour', 3_600_000]])(
    'stores all but one fix per segment: %s', async (_, ahead) => {
      const { source, store, attempt, clock } = await started();
      const live = (fromS: number) => {
        for (let s = fromS; s < fromS + 30; s++) {
          clock.now = T0 + s * 1000;
          source.emit(fixAt(s * 1000 - ahead, s * 3));
        }
      };
      live(1);
      await attempt('pause', 31_000);
      await attempt('resume', 40_000);
      live(41);
      expect(store.times().map((s) => s.length)).toEqual([29, 29]);
    });
});

describe('recover', () => {
  const crashed = () => {
    const s = setup();
    s.store.runs.set('run-1', runData('recording', [
      { startedAt: T0, endedAt: null, fixes: [fixAt(0, 0), fixAt(1000, 5), fixAt(2000, 10)] }]));
    s.clock.now = T0 + 600_000;
    return s;
  };

  it('always ends a leftover GPS session when there is no unfinished run', async () => {
    const { controller, journal, phase } = setup();
    await controller.recover();
    expect(journal).toEqual(['source.stop']);
    expect(phase()).toBe('idle');
  });

  it('pauses an interrupted run in the store and on screen, without resuming it', async () => {
    const { controller, store, source } = crashed();
    await controller.recover();
    expect(controller.view().state).toMatchObject({ phase: 'paused', interruptedAt: T0 + 2000, pointCount: 3 });
    expect(store.loadUnfinished()).toMatchObject({ run: { status: 'paused' }, segments: [{ endedAt: T0 + 2000 }] });
    expect(source.active).toBe(false);
  });

  it('records again after Verder, although GPS never started in this process', async () => {
    const { controller, store, source, attempt } = crashed();
    await controller.recover();
    await attempt('resume', 601_000);
    source.emit(fixAt(602_000, 500));
    expect(store.times()).toEqual([[T0, T0 + 1000, T0 + 2000], [T0 + 602_000]]);
    await attempt('pause', 603_000);
    await attempt('stop', 604_000);
    expect(store.listFinished()[0]).toMatchObject({ elapsedMs: 4000, pointCount: 4 });
  });

  it('can stop right after recovery', async () => {
    const { controller, store, attempt, source } = crashed();
    await controller.recover();
    await attempt('stop', 601_000);
    expect(store.listFinished()[0]).toMatchObject({ elapsedMs: 2000, pointCount: 3 });
    expect(source.session).toBe(false);
  });

  it('leaves a live run alone when the screen is created again', async () => {
    const { controller, source, journal } = await started();
    source.emit(fixAt(1000, 0));
    journal.length = 0;
    await controller.recover();
    expect(journal).toEqual([]);
    expect(source.active).toBe(true);
    expect(controller.view().state).toMatchObject({ phase: 'recording', pointCount: 1 });
  });
});
