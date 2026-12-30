import { File } from 'expo-file-system';
import { BackupError } from '../core/backup';
import { isRouteName } from '../core/strava/activities';
import { StravaError, type StravaErrorCode } from '../core/strava/errors';
import { discardSlowly, type StravaFiles } from '../core/strava/importActivities';
import { readFit, readGpx, readTcx, type Route } from '../core/strava/route';
import { pickBackup, type PickedBackup } from './backupFiles';
import { gunzip } from './gzip';
import { cleanUpLeftovers, shrinkImage } from './images';
import { store } from './recorder';

const MB = 1024 * 1024;
/** Far above what Strava makes: the longest route of a real export is 6 MB. */
const MAX_ROUTE = 40 * MB;
const MAX_CSV = 50 * MB;
const MAX_PHOTO = 30 * MB;
const TABLE = 'activities.csv';

/** Lets the screen draw, and hear a tap. */
export const pause = (): Promise<void> => new Promise((done) => { setTimeout(done, 0); });

/** After a start of the app: what is left of an import that Android cut off. */
export const discardLeftovers = (): Promise<void> => discardSlowly(store, pause);

const CODES: Partial<Record<BackupError['code'], StravaErrorCode>> = { notBackup: 'notStrava', noSpace: 'noSpace' };
/** For the runner. */
export const asStravaError = (error: unknown): StravaError =>
  error instanceof StravaError ? error : new StravaError((error instanceof BackupError ? CODES[error.code] : undefined) ?? 'unreadable');

export type StravaZip = StravaFiles & {
  table: string;
  /** In the zip. */
  sizeOf: (name: string) => number;
  /** On the phone, and in the database. */
  freeSpace: () => number;
};

/** Less than this left after a failure means that the storage is full. */
const MARGIN = 5 * MB;

async function readRoute(file: File, freeSpace: () => number): Promise<Route> {
  const name = file.name.toLowerCase();
  if (name.endsWith('.gz')) {
    const unpacked = new File(file.uri.slice(0, -'.gz'.length));
    try {
      await gunzip(file, unpacked, MAX_ROUTE);
      return await readRoute(unpacked, freeSpace);
    } catch (error) {
      // Before the part that was unpacked is deleted.
      throw freeSpace() < MARGIN ? new BackupError('noSpace') : error;
    } finally {
      if (unpacked.exists) unpacked.delete();
    }
  }
  if (name.endsWith('.fit')) return readFit(await file.bytes());
  return name.endsWith('.gpx') ? readGpx(await file.text()) : readTcx(await file.text());
}

async function open({ zip }: PickedBackup): Promise<StravaZip> {
  const files = await zip.files();
  // Someone who made the zip again can have everything in one folder.
  const table = files.map(({ name }) => name).filter((name) => /^([^/]+\/)?activities\.csv$/.test(name)).sort((a, b) => a.length - b.length)[0];
  if (table === undefined) throw new StravaError('notStrava');
  const folder = table.slice(0, -TABLE.length);
  const sizes = new Map(files.map(({ name, size }) => [name, size]));
  const sizeOf = (name: string): number => sizes.get(folder + name) ?? 0;

  async function take<T>(name: string, maxSize: number, use: (file: File) => Promise<T>): Promise<T> {
    if (!sizes.has(folder + name) || sizeOf(name) > maxSize) throw new Error('damaged');
    try {
      return await zip.take(folder + name, null, use);
    } catch (error) {
      // Of one file. With these, the others would fail too.
      if (error instanceof BackupError && (error.code === 'noSpace' || error.code === 'unreadable')) throw asStravaError(error);
      throw error;
    }
  }

  return {
    table: await take(TABLE, MAX_CSV, (file) => file.text()),
    sizeOf,
    freeSpace: () => zip.freeSpace() + store.reusableSpace(),
    route: async (name) => {
      if (!isRouteName(name)) throw new Error('damaged');
      return take(name, MAX_ROUTE, (file) => readRoute(file, zip.freeSpace));
    },
    photo: (name) => take(name, MAX_PHOTO, async (file) => {
      try {
        return await shrinkImage(file.uri);
      } finally {
        cleanUpLeftovers();
      }
    }),
  };
}

/** Lets the runner choose a zip. Null when that is cancelled. Throws a StravaError. */
export async function pickStrava(onChosen: () => void): Promise<StravaZip | null> {
  try {
    const picked = await pickBackup(onChosen);
    return picked && (await open(picked));
  } catch (error) {
    throw asStravaError(error);
  }
}
