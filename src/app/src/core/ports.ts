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

/** Synchronous; every method throws on failure. */
export interface ActivityStore {
  /** The newest finished run that was not analysed yet. */
  nextUnanalyzed(): string | null;
  markAnalyzed(id: string): void;
  /** Replaces the live distance of a finished run by the analysed one. */
  saveDistance(id: string, distanceM: number): void;
  /** Whether a finished run was ever in a confirmed backup. */
  isBackedUp(id: string): boolean;
  /** Deletes a finished run with its segments and points, completely or not at all. */
  deleteRun(id: string): void;
  alwaysShowsMap(): boolean;
  setAlwaysShowsMap(on: boolean): void;
}

/** Synchronous; every method throws on failure. */
export interface OnboardingStore {
  /** Only true on a new install, until finishOnboarding. */
  needsOnboarding(): boolean;
  finishOnboarding(): void;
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

export type BackupState = {
  lastBackupAt: number | null;
  /** The reminder stays away until this time. */
  remindAfter: number | null;
  /** Number of finished runs that are not in a confirmed backup. */
  missing: number;
};

/** Synchronous; every method throws on failure. */
export interface BackupStore {
  backupState(): BackupState;
  confirmBackup(runIds: readonly string[], at: number): void;
  setRemindAfter(at: number): void;
  hasRun(id: string): boolean;
  /** Adds a finished run that stays hidden until commitRestored. */
  addRestored(data: RunData): void;
  /** Shows all added runs at once. They count as backed up. */
  commitRestored(): void;
  /** Deletes the runs that are still hidden. */
  discardRestored(): void;
}

export interface ZipWriter {
  add(files: { name: string; content: string }[]): Promise<void>;
}

/** Every method throws a BackupError on failure. */
export interface ZipReader {
  files(): Promise<{ name: string; size: number }[]>;
  read(name: string, password: string): Promise<string>;
  /** Free storage in bytes. */
  freeSpace(): number;
}
