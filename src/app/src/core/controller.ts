import type { ActivityType } from './activityType';
import type { Gear } from './gear';
import type { LocationSource, RunStore, Totals } from './ports';
import { elapsedMs, reduce, type RecorderState } from './recorder';
import type { Fix, NewRun } from './types';

/** Error.message when start or resume fails on storage; view().saveFailed is then true. */
export const STORAGE_UNAVAILABLE = 'storage_unavailable';

/** Every change of the notification costs a little battery. */
const SHOW_EVERY_MS = 5000;

export type ControllerView = {
  state: RecorderState;
  saveFailed: boolean;
  gpsError: boolean;
  /** Phone time at which the last accepted fix came in; null after start and resume. */
  lastFixAt: number | null;
  /** The last fix while searching before the start. Never stored, and not part of the run. */
  found: Fix | null;
};

export type Controller = {
  /** Restores an unfinished run after the app was killed. Does nothing during a run. */
  recover(): Promise<void>;
  /** Turns GPS on before the start. Does nothing during a run. Never rejects: starting works without a position too. */
  search(): Promise<void>;
  /** Turns it off again. Does nothing during a run. */
  stopSearch(): Promise<void>;
  /** Rejects when recording cannot start; the state is then still idle. */
  start(type: ActivityType, gear: Gear | null): Promise<void>;
  pause(): Promise<void>;
  /** Rejects when GPS or storage fails; the run and GPS are then still paused. */
  resume(): Promise<void>;
  stop(): Promise<void>;
  view(): ControllerView;
  subscribe(listener: () => void): () => void;
};

export function createController(d: {
  store: RunStore;
  source: LocationSource;
  now(): number;
  newRun(type: ActivityType, gear: Gear | null): NewRun;
}): Controller {
  const { store, source } = d;
  let view: ControllerView = {
    state: { phase: 'idle' },
    saveFailed: false,
    gpsError: false,
    lastFixAt: null,
    found: null,
  };
  /** Whether GPS must be on before the start. */
  let wantsSearch = false;
  const listeners = new Set<() => void>();
  /** Fixes whose insert failed, oldest first. */
  let unsaved: { runId: string; segment: number; fix: Fix }[] = [];
  /** After a relaunch the source knows no callbacks yet, so resuming means starting it. */
  let sourceStarted = false;
  let recoverFailed = false;
  /** When the notification last got new totals. */
  let shownAt = 0;
  let queue: Promise<unknown> = Promise.resolve();

  function update(change: Partial<ControllerView>): void {
    view = { ...view, ...change };
    listeners.forEach((listener) => listener());
  }

  function totals(): Totals {
    const { state } = view;
    shownAt = d.now();
    return { distanceM: state.phase === 'idle' ? 0 : state.distanceM, elapsedMs: elapsedMs(state, shownAt) };
  }

  /** Runs steps that wait for the source one after the other, also after quick taps. */
  function enqueue(step: () => Promise<void>): Promise<void> {
    const result = queue.then(step);
    queue = result.catch(() => {});
    return result;
  }

  /** Storage can fail at any time (disk full). Reports it instead of throwing. */
  function save(write: () => void): boolean {
    try {
      write();
      return true;
    } catch {
      update({ saveFailed: true });
      return false;
    }
  }

  function saveFixes(): void {
    while (unsaved[0]) {
      const { runId, segment, fix } = unsaved[0];
      store.appendFix(runId, segment, fix);
      unsaved.shift();
    }
  }

  /** After another failure: saving is only still reported as failing while fixes are unsaved. */
  function clearOldSaveFailure(): void {
    if (unsaved.length === 0) update({ saveFailed: false });
  }

  // Synchronous on purpose: timers may stand still while the screen is off.
  function onFix(fix: Fix): void {
    const state = reduce(view.state, { type: 'FIX', fix });
    if (state === view.state || state.phase !== 'recording') return;
    // Dropped as a possible cached position; only the state remembers it.
    if (state.lastFix !== fix) return update({ state });
    unsaved.push({ runId: state.run.id, segment: state.segments.length - 1, fix });
    const saved = save(saveFixes);
    update({ state, saveFailed: !saved, gpsError: false, lastFixAt: d.now() });
    // The clock can also be set back.
    if (Math.abs(d.now() - shownAt) >= SHOW_EVERY_MS) source.show(totals());
  }

  function onError(): void {
    if (view.state.phase === 'recording') update({ gpsError: true });
  }

  function onFound(fix: Fix): void {
    if (wantsSearch && view.state.phase === 'idle') update({ found: fix, gpsError: false, lastFixAt: d.now() });
  }

  async function searchNow(): Promise<void> {
    if (!wantsSearch || view.state.phase !== 'idle') return;
    await source.search(onFound, () => {
      if (wantsSearch && view.state.phase === 'idle') update({ gpsError: true });
    }).catch(() => update({ gpsError: true }));
  }

  async function startSource(): Promise<void> {
    await source.start(onFix, onError, totals());
    sourceStarted = true;
  }

  /** GPS off and the notification on "paused", also when the source failed halfway. */
  async function pauseSource(): Promise<void> {
    await source.pause(totals()).catch(() => {});
  }

  async function stopSource(): Promise<void> {
    sourceStarted = false;
    await source.stop().catch(() => {});
  }

  async function recoverRun(): Promise<void> {
    if (view.state.phase !== 'idle') return;
    let data;
    try {
      data = store.loadUnfinished();
      recoverFailed = false;
    } catch {
      recoverFailed = true;
      update({ saveFailed: true });
      return;
    }
    const state = data ? reduce(view.state, { type: 'RECOVER', data }) : view.state;
    if (state.phase === 'idle') return stopSource();
    let saved = true;
    if (data?.run.status === 'recording') {
      const endedAt = state.segments.at(-1)?.endedAt ?? state.run.startedAt;
      saved = save(() => store.pause(state.run.id, endedAt));
    }
    update({ state, saveFailed: !saved });
    // The library may have restarted the session by itself: show that it is paused.
    await pauseSource();
  }

  return {
    recover: () => enqueue(recoverRun),

    search: () => {
      wantsSearch = true;
      if (view.state.phase === 'idle') update({ found: null, gpsError: false, lastFixAt: null });
      return enqueue(searchNow);
    },

    stopSearch: () => {
      wantsSearch = false;
      return enqueue(async () => {
        if (wantsSearch || view.state.phase !== 'idle') return;
        await stopSource();
        update({ found: null, gpsError: false, lastFixAt: null });
      });
    },

    start: (type, gear) =>
      enqueue(async () => {
        if (recoverFailed) await recoverRun();
        if (view.state.phase !== 'idle') return;
        if (recoverFailed) throw new Error(STORAGE_UNAVAILABLE);
        try {
          await startSource();
          const run = d.newRun(type, gear);
          store.createRun(run);
          update({
            state: reduce(view.state, { type: 'START', run }),
            saveFailed: false,
            gpsError: false,
            lastFixAt: null,
            found: null,
          });
        } catch (error) {
          await stopSource();
          clearOldSaveFailure();
          await searchNow();
          throw error;
        }
      }),

    pause: async () => {
      const at = d.now();
      const state = reduce(view.state, { type: 'PAUSE', at });
      if (state === view.state || state.phase === 'idle') return;
      if (!save(() => store.pause(state.run.id, at))) return;
      // Fixes that still cannot be saved stay in memory; stopping waits for them.
      const saved = save(saveFixes);
      update({ state, saveFailed: !saved, gpsError: false });
      await enqueue(pauseSource);
    },

    resume: () =>
      enqueue(async () => {
        if (view.state.phase !== 'paused') return;
        try {
          await (sourceStarted ? source.resume(totals()) : startSource());
        } catch (error) {
          await pauseSource();
          clearOldSaveFailure();
          throw error;
        }
        // The user may have stopped the run in the meantime.
        const at = d.now();
        const state = reduce(view.state, { type: 'RESUME', at });
        if (state === view.state || state.phase === 'idle') return;
        const saved = save(() => {
          saveFixes();
          store.resume(state.run.id, state.segments.length - 1, at);
        });
        if (!saved) {
          await pauseSource();
          throw new Error(STORAGE_UNAVAILABLE);
        }
        update({ state, saveFailed: false, gpsError: false, lastFixAt: null });
      }),

    stop: async () => {
      const { state } = view;
      if (state.phase !== 'paused') return;
      const at = d.now();
      const saved = save(() => {
        saveFixes();
        store.finish(state.run.id, at, {
          elapsedMs: elapsedMs(state, at),
          distanceM: state.distanceM,
          pointCount: state.pointCount,
        });
      });
      if (!saved) return;
      update({ state: reduce(state, { type: 'STOP', at }), saveFailed: false, gpsError: false });
      await enqueue(stopSource);
    },

    view: () => view,

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
