import type { TrimExtra } from './sharing/trim';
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
  /** Deletes a finished run with its segments and points, completely or not at all. Its links are retired. */
  deleteRun(id: string): void;
  alwaysShowsMap(): boolean;
  setAlwaysShowsMap(on: boolean): void;
}

export type ActiveShare = { id: string; key: string; deleteCode: string; expiresAt: number };

/** Links to runs on the server. Synchronous; every method throws on failure. */
export interface ShareStore {
  /** Known, but not visible until activateShare. */
  addShare(share: { id: string; runId: string; key: string; deleteCode: string; createdAt: number }): void;
  /** Does nothing when the share was retired in the meantime. */
  activateShare(id: string, expiresAt: number): void;
  /** Hides it. It must be removed from the server. */
  retireShare(id: string): void;
  /** Retires the shares that never became active, and forgets active ones that expired before the given time. */
  retireUploads(expiredBefore: number): void;
  retiredShares(): { id: string; deleteCode: string; createdAt: number }[];
  forgetShare(id: string): void;
  activeShare(runId: string, now: number): ActiveShare | null;
  /** Ids of the runs with an active share. */
  sharedRuns(now: number): string[];
  trimExtra(runId: string): TrimExtra | null;
  saveTrimExtra(runId: string, extra: TrimExtra): void;
}

/** Every method rejects when the server did not confirm it. */
export interface ShareServer {
  upload(id: string, deleteCode: string, content: string): Promise<void>;
  remove(id: string, deleteCode: string): Promise<'removed' | 'missing'>;
}

export interface ShareCrypto {
  id(): string;
  deleteCode(): string;
  /** From 0 up to 1, and not predictable. */
  random(): number;
  /** With a new key each time. The key is in base64url, the content in base64. */
  encrypt(text: string): Promise<{ key: string; content: string }>;
}

/** Synchronous; every method throws on failure. */
export interface OnboardingStore {
  /** Only true on a new install, until finishOnboarding. */
  needsOnboarding(): boolean;
  finishOnboarding(): void;
}

export type Language = 'en' | 'nl';

/** Synchronous; every method throws on failure. */
export interface SettingsStore {
  /** Null until the runner chooses one. */
  language(): Language | null;
  setLanguage(language: Language): void;
  /** Whether an export gets a password. True until the runner turns it off. */
  protectsExport(): boolean;
  setProtectsExport(on: boolean): void;
}

/** What the notification shows about the run. */
export type Totals = { distanceM: number; elapsedMs: number };

export interface LocationSource {
  /** Session first, then the watcher. */
  start(onFix: (fix: Fix) => void, onError: (code: string) => void, totals: Totals): Promise<void>;
  pause(totals: Totals): Promise<void>;
  resume(totals: Totals): Promise<void>;
  /** Changes the notification of a running recording. Never fails, and does nothing after a pause or stop. */
  show(totals: Totals): void;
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
  files(): Promise<{ name: string; size: number; isEncrypted: boolean }[]>;
  /** Without a password only for a zip that has none. */
  read(name: string, password: string | null): Promise<string>;
  /** Free storage in bytes. */
  freeSpace(): number;
}
