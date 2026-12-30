import { MAX_IMAGES } from './images';
import type { BackupStore, ImageStore, RunStore, ZipImages, ZipReader, ZipWriter } from './ports';
import type { Fix, RunData, RunSummary } from './types';
import { writeGpx } from './gpx';
import { readActivityType } from './activityType';
import { readGear } from './gear';
import { readLabels } from './labels';
import { cleanDescription, cleanName, nameOf } from './runName';

const FORMAT = 1;
/** Keeps its old name, so that every version can read every file. */
export const MANIFEST = 'draf-back-up.json';
const RUN_ENTRY = /^run-\d{3,}\.json$/;
/** The images of a run have its number. Older versions of Draf ignore them. */
const IMAGE_ENTRY = /^(run-\d{3,})-([1-9])\.jpg$/;

/** 32 characters without I, O, 0 and 1, so one character is exactly 5 bits. */
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PASSWORD_LENGTH = 25;
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** Free space needed per byte of run data: the unpacked file, the database and its journal. */
const SPACE_FACTOR = 3;
/** Damage can make the right password look wrong for one file, but not for this many. */
const MAX_WRONG = 5;

const REMIND_FROM = 5;

export type BackupErrorCode =
  | 'notBackup'
  | 'unreadable'
  | 'tooNew'
  | 'noSpace'
  /** About one file in the zip. */
  | 'wrongPassword'
  | 'damaged';

export class BackupError extends Error {
  constructor(readonly code: BackupErrorCode) {
    super(code);
  }
}

export type Progress = (done: number, total: number) => void;

export type RestoreResult = {
  added: number;
  present: number;
  failed: number;
  /** Only of an export. `failed`: images that could not be read. `completed`: activities that were already on the phone, and got their images back. */
  images?: { failed: number; completed: number };
};

const group = (text: string): string => (text.match(/.{1,5}/g) ?? []).join('-');

/** 125 random bits from two random UUIDs. Their fixed version and variant digits are skipped. */
export function createPassword(uuids: readonly [string, string]): string {
  const digits = uuids
    .map((uuid) => {
      if (!UUID_V4.test(uuid)) throw new Error('no_random_source');
      const hex = uuid.replaceAll('-', '');
      return hex.slice(0, 12) + hex.slice(13, 16) + hex.slice(17);
    })
    .join('');
  const chars = Array.from({ length: PASSWORD_LENGTH }, (_, i) => {
    const byte = parseInt(digits.slice(2 * i, 2 * i + 2), 16);
    return ALPHABET.charAt(byte % ALPHABET.length);
  });
  return group(chars.join(''));
}

/** Corrects lower case, spaces and missing hyphens. */
export const normalizePassword = (input: string): string =>
  group(input.toUpperCase().replace(/[^A-Z0-9]/g, ''));

export const isSamePassword = (password: string, input: string): boolean => normalizePassword(input) === password;

const localTime = (at: number, utcOffsetMin: number): string => new Date(at + utcOffsetMin * 60_000).toISOString();

/** Names in a password manager. They are the same in every language, so that a new password can replace the old one. */
export const CLOUD_PASSWORD_NAME = 'Draf backup';
/** With the local time, because older exports still need their own password. */
export const exportPasswordName = (at: number, utcOffsetMin: number): string =>
  `Draf export ${localTime(at, utcOffsetMin).slice(0, 16).replace('T', ' ')}`;

/** Name with the local date. */
export const backupFileName = (at: number, utcOffsetMin: number): string =>
  `draf-export-${localTime(at, utcOffsetMin).slice(0, 10)}.zip`;

/** The same name, or the first one with a number that is still free. */
export function freeFileName(name: string, taken: readonly string[]): string {
  let free = name;
  for (let i = 2; taken.includes(free); i++) free = name.replace(/\.zip$/, `-${i}.zip`);
  return free;
}

export const shouldRemind = (missing: number): boolean => missing >= REMIND_FROM;

export function serializeRun({ run, segments }: RunData): string {
  // A restored run is analysed again.
  const { status: _, movingS: _m, name, description, labels, gear, ...rest } = run;
  return JSON.stringify({
    format: FORMAT,
    // The name only when it is not the one from Draf. Older versions of Draf ignore the name, description, labels, gear and type.
    run: { ...rest, ...(name !== null && { name }), ...(description !== null && { description }), ...(labels.length > 0 && { labels }), ...(gear !== null && { gear }) },
    segments: segments.map(({ fixes, ...segment }) => ({
      ...segment,
      fixes: fixes.map((f) => [f.t, f.lat, f.lon, f.alt, f.mslAlt, f.acc]),
    })),
  });
}

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const isNumberOrNull = (value: unknown): value is number | null => value === null || isNumber(value);
const isCount = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;
/** What a Date can hold, also after adding a time zone. */
const isTime = (value: unknown): value is number =>
  isNumber(value) && Math.abs(value) <= 8.6e15;

function requireThat(ok: boolean): asserts ok {
  if (!ok) throw new BackupError('damaged');
}

function parseJson(text: string): Json {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new BackupError('damaged');
  }
  requireThat(isObject(value) && isCount(value.format) && value.format > 0);
  if (value.format > FORMAT) throw new BackupError('tooNew');
  return value;
}

function parseFix(value: unknown): Fix {
  requireThat(Array.isArray(value));
  const [t, lat, lon, alt, mslAlt, acc] = value as unknown[];
  requireThat(isTime(t) && isNumber(lat) && isNumber(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180);
  requireThat(isNumberOrNull(alt) && isNumberOrNull(mslAlt) && isNumberOrNull(acc));
  return { t, lat, lon, alt, mslAlt, acc };
}

/** Throws a BackupError when anything is wrong, so that a run is restored completely or not at all. */
export function parseRun(text: string): RunData {
  const { run, segments } = parseJson(text);
  requireThat(isObject(run) && Array.isArray(segments) && segments.length > 0);
  const { id, startedAt, endedAt, utcOffsetMin, timeZone, elapsedMs, distanceM, pointCount, name, description, labels, gear, type } = run;
  requireThat(typeof id === 'string' && id !== '' && typeof timeZone === 'string');
  requireThat(isTime(startedAt) && isTime(endedAt));
  requireThat(Number.isSafeInteger(utcOffsetMin) && Math.abs(utcOffsetMin as number) <= 24 * 60);
  requireThat(isNumber(elapsedMs) && elapsedMs >= 0 && isNumber(distanceM) && distanceM >= 0);
  requireThat(isCount(pointCount));
  const summary: RunSummary = {
    id, status: 'finished', type: readActivityType(type), startedAt, endedAt, utcOffsetMin: utcOffsetMin as number, timeZone,
    elapsedMs, distanceM, movingS: null, pointCount,
    // A name or description that is wrong must not cost the run.
    name: typeof name === 'string' ? cleanName(name) : null,
    description: typeof description === 'string' ? cleanDescription(description) : null,
    labels: readLabels(labels),
    gear: readGear(gear),
  };
  let lastSeq = -1;
  const parsed = segments.map((segment: unknown) => {
    requireThat(isObject(segment) && Array.isArray(segment.fixes));
    const { seq, startedAt: from, endedAt: to } = segment;
    requireThat(isCount(seq) && seq > lastSeq && isTime(from) && isTime(to));
    lastSeq = seq;
    const fixes = segment.fixes.map(parseFix);
    requireThat(fixes.every((fix, i) => i === 0 || fix.t > fixes[i - 1]!.t));
    return { seq, startedAt: from, endedAt: to, fixes };
  });
  return { run: summary, segments: parsed };
}

/** Writes all finished runs, oldest first, and returns their ids. `keywordsOf` gives what is in the GPX file of a run besides its name. Throws when anything fails. */
export async function writeBackup(
  store: Pick<RunStore, 'listFinished' | 'loadRun'> & Pick<ImageStore, 'imagesOf'>,
  zip: ZipWriter,
  onProgress: Progress,
  keywordsOf: (run: RunSummary) => string[],
): Promise<string[]> {
  const runs = store.listFinished().reverse();
  await zip.add([{ name: MANIFEST, content: JSON.stringify({ format: FORMAT, runs: runs.length }) }]);
  for (const [i, run] of runs.entries()) {
    onProgress(i, runs.length);
    const data = store.loadRun(run.id);
    if (!data) throw new Error('run_not_found');
    const name = `run-${String(i + 1).padStart(3, '0')}`;
    const files: Parameters<ZipWriter['add']>[0] = [{ name: `${name}.json`, content: serializeRun(data) }];
    if (run.pointCount > 0) files.push({ name: `${name}.gpx`, content: writeGpx(data, nameOf(run), keywordsOf(data.run)) });
    store.imagesOf(run.id).forEach((image, at) => files.push({ name: `${name}-${at + 1}.jpg`, image }));
    await zip.add(files);
  }
  onProgress(runs.length, runs.length);
  return runs.map((run) => run.id);
}

const codeOf = (error: unknown): BackupErrorCode | null =>
  error instanceof BackupError ? error.code : null;

/** `password` is null when the file has none. */
export type OpenBackup = {
  zip: ZipReader;
  password: string | null;
  entries: string[];
  missing: number;
  /** By the name of the entry of their run, in their order. */
  images: Map<string, string[]>;
};

/** Never more than an activity can have, whatever the file says. */
function imagesByRun(names: readonly string[]): Map<string, string[]> {
  const byRun = new Map<string, string[]>();
  for (const name of [...names].sort()) {
    const run = IMAGE_ENTRY.exec(name)?.[1];
    if (run === undefined) continue;
    const images = byRun.get(`${run}.json`) ?? [];
    if (images.length < MAX_IMAGES) byRun.set(`${run}.json`, [...images, name]);
  }
  return byRun;
}

/**
 * Tries a password; a file without one ignores it. Returns null when it is wrong; throws a BackupError when
 * no password can help. Changes nothing on the phone.
 */
export async function openBackup(zip: ZipReader, input: string): Promise<OpenBackup | null> {
  const files = await zip.files();
  if (!files.some((file) => file.name === MANIFEST)) throw new BackupError('notBackup');
  const password = files.some((file) => file.isEncrypted) ? input : null;
  const runFiles = files.filter((file) => RUN_ENTRY.test(file.name));
  const size = runFiles.reduce((sum, file) => sum + file.size, 0);
  const imageSize = files.reduce((sum, file) => sum + (IMAGE_ENTRY.test(file.name) ? file.size : 0), 0);
  if (size * SPACE_FACTOR + imageSize > zip.freeSpace()) throw new BackupError('noSpace');
  const entries = runFiles.map((file) => file.name).sort((a, b) => a.length - b.length || (a < b ? -1 : 1));

  let wrong = 0;
  for (const name of [MANIFEST, ...entries]) {
    try {
      const content = parseJson(await zip.read(name, password));
      const expected = name === MANIFEST && isCount(content.runs) ? content.runs : 0;
      return { zip, password, entries, missing: Math.max(0, expected - entries.length), images: imagesByRun(files.map((file) => file.name)) };
    } catch (error) {
      const code = codeOf(error);
      if (code === 'wrongPassword') {
        if (++wrong === MAX_WRONG) return null;
      } else if (code !== 'damaged') throw error;
    }
  }
  if (wrong > 0) return null;
  throw new BackupError('unreadable');
}

/**
 * Adds the runs that are not on the phone yet, and images to runs without any. What is damaged is counted and skipped. When it throws,
 * nothing was added. Without `images`, as for the cloud backup, there are only runs.
 */
export async function restoreBackup(
  store: Pick<BackupStore, 'hasRun' | 'addRestored' | 'commitRestored' | 'discardRestored'>,
  { zip, password, entries, missing, images: imageEntries }: Omit<OpenBackup, 'images'> & Partial<Pick<OpenBackup, 'images'>>,
  onProgress: Progress,
  images?: Pick<BackupStore, 'addRestoredImages'> & Pick<ImageStore, 'imagesOf'> & ZipImages,
): Promise<RestoreResult> {
  const result: RestoreResult = { added: 0, present: 0, failed: missing, ...(images && { images: { failed: 0, completed: 0 } }) };

  /** Only the storage of the phone can make these fail. */
  function write(step: () => void): void {
    try {
      step();
    } catch {
      throw new BackupError('noSpace');
    }
  }

  async function read(name: string): Promise<RunData | null> {
    try {
      return parseRun(await zip.read(name, password));
    } catch (error) {
      const code = codeOf(error);
      if (code === 'damaged' || code === 'wrongPassword') return null;
      throw error;
    }
  }

  /** The images of these are waiting. A damaged export can have a run twice. */
  const given = new Set<string>();
  /** For a run without images. Returns whether any was added. */
  async function addImages(runId: string, entry: string): Promise<boolean> {
    const names = imageEntries?.get(entry) ?? [];
    if (!images || names.length === 0 || given.has(runId) || images.imagesOf(runId).length > 0) return false;
    const files: string[] = [];
    for (const name of names) {
      try {
        files.push(await images.readImage(name, password));
      } catch (error) {
        const code = codeOf(error);
        if (code !== 'damaged' && code !== 'wrongPassword') throw error;
        result.images!.failed++;
      }
    }
    if (files.length > 0) {
      write(() => images.addRestoredImages(runId, files));
      given.add(runId);
    }
    return files.length > 0;
  }

  write(() => store.discardRestored());
  try {
    for (const [i, name] of entries.entries()) {
      onProgress(i, entries.length);
      const data = await read(name);
      if (!data) {
        result.failed++;
      } else if (store.hasRun(data.run.id)) {
        result.present++;
        if (await addImages(data.run.id, name)) result.images!.completed++;
      } else {
        write(() => store.addRestored(data));
        await addImages(data.run.id, name);
        result.added++;
      }
    }
    write(() => store.commitRestored());
  } catch (error) {
    try {
      store.discardRestored();
    } catch {
      // They stay hidden, and are removed at the next start.
    }
    throw error;
  }
  onProgress(entries.length, entries.length);
  return result;
}
