import type { Fix, NewRun, RunData, RunSummary } from './types';

/** Synchronous; every method throws on failure. */
export interface RunStore {
  /** Also opens segment 0. */
  createRun(run: NewRun): void;
  /** The same t again is ignored. */
  appendFix(runId: string, segment: number, fix: Fix): void;
  pause(runId: string, at: number): void;
  resume(runId: string, segment: number, at: number): void;
  finish(
    runId: string,
    at: number,
    totals: { elapsedMs: number; distanceM: number; pointCount: number },
  ): void;
  loadUnfinished(): RunData | null;
  /** Newest first. */
  listFinished(): RunSummary[];
  loadRun(id: string): RunData | null;
}

export interface LocationSource {
  /** Session first, then the watcher. */
  start(onFix: (fix: Fix) => void, onError: (code: string) => void): Promise<void>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  /** Safe to repeat. */
  stop(): Promise<void>;
  /** Called when the app returns to the foreground. */
  reviveIfNeeded(): void;
}
