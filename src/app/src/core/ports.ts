import type { ActivityType } from './activityType';
import type { Gear, GearEdit, GearInfo } from './gear';
import type { ImageStyle } from './imageStyle';
import type { LabelInfo } from './labels';
import type { KeptPart } from './sharing/choices';
import type { TrimExtra } from './sharing/trim';
import type { Cut } from './trimEnd';
import type { Unit } from './statistics';
import type { Fix, NewRun, RunData, RunEdit, RunSummary } from './types';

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
  /** The newest finished run that was not analysed yet. Those with an analysis that was cut off come last, and only three times. */
  nextUnanalyzed(): string | null;
  /** Counts the attempt, in case the app is closed or crashes before finishAnalysis. */
  startAnalysis(id: string): void;
  finishAnalysis(id: string): void;
  /** Replaces the live distance of a finished run by the analysed one, and adds its moving time. */
  saveAnalysis(id: string, figures: { distanceM: number; movingS: number }): void;
  /** Whether a finished run was ever in a confirmed backup. */
  isBackedUp(id: string): boolean;
  /** Deletes a finished run with its segments and points, completely or not at all. */
  deleteRun(id: string): void;
  /**
   * Saves everything that the runner can change, completely or not at all. `figures` belong to a new type, and are null when
   * they stay the same. `made` are the labels that the runner typed: from now on they can be chosen, also when they were hidden.
   * `images` replace those of the run, as in saveImages. Every cloud backup that has the run gets it again. Throws when the run does not exist.
   */
  editRun(
    id: string, edit: RunEdit, figures: { distanceM: number; movingS: number | null } | null, at: number, made?: readonly string[],
    images?: readonly string[],
  ): void;
  /**
   * Deletes everything of a finished run after the cut, completely or not at all. It then counts as not in an export, and every cloud backup that
   * has the run gets it again. Throws when the run does not exist.
   */
  trimRun(id: string, cut: Cut, figures: { elapsedMs: number; distanceM: number; movingS: number; pointCount: number }, at: number): void;
  /** The setting for the map. Without it, the runner can still show the map once. */
  alwaysShowsMap(): boolean;
  setAlwaysShowsMap(on: boolean): void;
}

/** The labels that the runner can choose from. Synchronous; every method throws on failure. */
export interface LabelStore {
  /** In the order of the screen. */
  listLabels(): LabelInfo[];
  /** Also shows one that was hidden. */
  addLabel(label: string): void;
  /** Activities keep a hidden label. */
  setLabelHidden(label: string, isHidden: boolean): void;
  /** Also takes it off every activity, completely or not at all. Cloud backups get those activities again. */
  deleteLabel(label: string, at: number): void;
}

/** What the runner uses during activities. Synchronous; every method throws on failure. */
export interface GearStore {
  /** By kind and name, also what is hidden. */
  listGear(): GearInfo[];
  /** Of the newest finished activity of this type. Null without it, and when it is hidden. */
  lastGear(type: ActivityType): Gear | null;
  /** Adds or changes it. Cloud backups get its activities again, also after hiding and deleting. */
  saveGear(gear: GearEdit, at: number): Gear;
  /** Activities keep it. */
  setGearHidden(id: string, isHidden: boolean, at: number): void;
  /** Also takes it off every activity, completely or not at all. */
  deleteGear(id: string, at: number): void;
}

/**
 * The images of activities, as names of files in the order of the screen. Never part of a RunSummary or RunData, so that they cannot
 * end up in the cloud backup. Synchronous; every method throws on failure.
 */
export interface ImageStore {
  imagesOf(runId: string): string[];
  /** Of all activities, for cleaning up. */
  allImages(): string[];
  /** Replaces them, completely or not at all. An activity with a new image counts as not in an export. Throws when the run does not exist. */
  saveImages(runId: string, files: readonly string[]): void;
}

/** What is hidden of a shared image. Synchronous; every method throws on failure. */
export interface ShareStore {
  trimExtra(runId: string): TrimExtra | null;
  saveTrimExtra(runId: string, extra: TrimExtra): void;
}

export type CloudBackup = {
  id: string;
  accessKey: string;
  /** Turned off or replaced on another phone. */
  isClosed: boolean;
  contactAt: number | null;
  lastAt: number | null;
};

/** `current` is the one in use, `next` gets a new password, and `retired` must still be deleted from the server. */
export type CloudRole = 'current' | 'next' | 'retired';

/** What is in the encrypted cloud backup. Synchronous; every method throws on failure. */
export interface CloudStore {
  /** At most one, except for `retired`. */
  cloudBackups(role: CloudRole): CloudBackup[];
  /** An earlier `next` is retired. */
  addCloudBackup(backup: { id: string; accessKey: string; role: 'current' | 'next' }): CloudBackup;
  /** Makes `next` the current one, and retires the one before it. */
  promoteCloudBackup(id: string): void;
  closeCloudBackup(id: string): void;
  forgetCloudBackup(id: string): void;
  saveCloudContact(id: string, at: number): void;
  /** Remembers since when runs are waiting. Does not change the time of runs that it already knows. */
  noteWaiting(id: string, at: number): void;
  /** What must be done first: deleting, and then the newest run. */
  nextCloudFile(id: string): { runId: string; task: 'upload' | 'remove' | 'replace' } | null;
  /** The run in the backup differs from the one on the phone. */
  replaceCloudFile(id: string, runId: string, at: number): void;
  /** The old file is gone, so that the run can be uploaded again. */
  noteReplaced(id: string, runId: string): void;
  cloudRemovals(id: string): string[];
  /** Does nothing when the run was deleted in the meantime. */
  saveCloudFile(id: string, runId: string, state: 'uploaded' | 'tooLarge', at: number | null): void;
  forgetCloudFile(id: string, runId: string): void;
  clearCloudFiles(id: string): void;
  cloudCounts(id: string): { waiting: number; waitingSince: number | null; tooLarge: number };
}

type CloudAccess = { id: string; accessKey: string };

/** Every method rejects with a CloudError when the server did not confirm it. */
export interface CloudServer {
  /** Also fine when it exists. */
  create(backup: CloudAccess): Promise<void>;
  /** The names of its files. Counts as contact. */
  open(backup: CloudAccess): Promise<string[]>;
  close(backup: CloudAccess): Promise<void>;
  /** Also fine when the file exists. */
  add(backup: CloudAccess, name: string, content: string): Promise<void>;
  /** Null when the file does not exist. */
  read(backup: CloudAccess, name: string): Promise<string | null>;
  remove(backup: CloudAccess, name: string): Promise<void>;
  /** Stops the request that is under way. */
  cancel(): void;
}

export interface CloudCrypto {
  sha256(bytes: Uint8Array): Promise<Uint8Array>;
  /** With a new nonce each time, and only readable again with the same context. The content is in base64. */
  encrypt(text: string, key: Uint8Array, context: string): Promise<string>;
  /** Throws when the content was changed, or belongs to another key or context. */
  decrypt(content: string, key: Uint8Array, context: string): Promise<string>;
}

/** Android's protected storage, by the id of the backup. */
export interface CloudPasswords {
  /** Null when it cannot be read. */
  load(id: string): Promise<string | null>;
  /** Throws when it cannot be read back. */
  save(id: string, password: string): Promise<void>;
  /** Never fails. */
  remove(id: string): Promise<void>;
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
  /** Of the last recording. */
  lastType(): ActivityType;
  setLastType(type: ActivityType): void;
  /** Whether the last shared image had this part. Null until the runner changes it. */
  sharesPart(part: KeptPart): boolean | null;
  setSharesPart(part: KeptPart, on: boolean): void;
  /** Of the last shared image. */
  imageStyle(): ImageStyle;
  setImageStyle(style: ImageStyle): void;
  /** How the runner divided the statistics the last time. */
  statisticsUnit(): Unit;
  setStatisticsUnit(unit: Unit): void;
}

/** What the notification shows about the run. */
export type Totals = { distanceM: number; elapsedMs: number };

export interface LocationSource {
  /** Only GPS, without a session or notification, for as long as the app is visible. `start` or `stop` ends it. */
  search(onFix: (fix: Fix) => void, onError: (code: string) => void): Promise<void>;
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

/** Of a run that was analysed. The moving time is null when it cannot be known. */
export type Figures = { distanceM: number; movingS: number | null };

export type BackupState = {
  lastBackupAt: number | null;
  /** Number of finished runs that are not in a confirmed backup. */
  missing: number;
};

/** Synchronous; every method throws on failure. */
export interface BackupStore {
  backupState(): BackupState;
  confirmBackup(runIds: readonly string[], at: number): void;
  hasRun(id: string): boolean;
  /** Adds a finished run that stays hidden until commitRestored. With `figures`, it is not analysed again. */
  addRestored(data: RunData, isInExport?: boolean, figures?: Figures): void;
  /** Images for a run that was added, or for one on the phone that has none. They stay hidden until commitRestored too. */
  addRestoredImages(runId: string, files: readonly string[]): void;
  /** Shows all added runs and images at once. */
  commitRestored(): void;
  /** Deletes the runs and images that are still hidden. The files are left to the clean-up. */
  discardRestored(): void;
  /** The same for one run, because many of them take long. Returns false when nothing was left. */
  discardNext(): boolean;
  /** Gives the room of many deleted runs back to the phone, if that is quick. */
  shrink(): void;
  /** In bytes: room in the database that new runs use first. */
  reusableSpace(): number;
}

export interface ZipWriter {
  /** A text, or a copy of a stored image. */
  add(files: ({ name: string; content: string } | { name: string; image: string })[]): Promise<void>;
}

/** The images in a zip. Throws a BackupError on failure. */
export interface ZipImages {
  /** Stores an image with a new name, and returns that. Only a JPEG of a normal size. */
  readImage(name: string, password: string | null): Promise<string>;
}

/** Every method throws a BackupError on failure. */
export interface ZipReader {
  files(): Promise<{ name: string; size: number; isEncrypted: boolean }[]>;
  /** Without a password only for a zip that has none. */
  read(name: string, password: string | null): Promise<string>;
  /** Free storage in bytes. */
  freeSpace(): number;
}
