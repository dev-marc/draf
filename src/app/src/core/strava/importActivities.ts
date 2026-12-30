import { analyzeRun } from '../runAnalysis';
import type { BackupStore, Figures } from '../ports';
import type { RunData } from '../types';
import { StravaError } from './errors';
import type { StravaActivity } from './activities';
import type { Chosen } from './plan';
import type { Route } from './route';

type Store = Pick<BackupStore, 'addRestored' | 'addRestoredImages' | 'commitRestored' | 'discardNext' | 'shrink'>;

/** Both throw when the file is damaged, and a StravaError when the import cannot go on. */
export type StravaFiles = {
  route: (name: string) => Promise<Route>;
  /** Stores a smaller copy, and returns its name. */
  photo: (name: string) => Promise<string>;
};

export type Zone = { utcOffsetMin: (at: number) => number; name: string };
export type ImportResult = { added: number; failed: number; failedPhotos: number };

/** The clocks of the file and of Strava can differ a little. */
const CLOCK_MS = 10_000;

/**
 * Leaves out what the runner cut off in Strava: the file still has the whole route. That part can be a home, and it would count twice when the
 * activity was split.
 */
function crop(route: Route, { startedAt, elapsedMs }: StravaActivity): Route {
  const [from, to] = [startedAt - CLOCK_MS, startedAt + elapsedMs + CLOCK_MS];
  const cropped = route.map((fixes) => fixes.filter(({ t }) => t >= from && t <= to)).filter((fixes) => fixes.length > 0);
  // Nothing is left when the runner changed the time in Strava.
  return elapsedMs > 0 && hasLine(cropped) ? cropped : route;
}

/** One point is not a route. */
const hasLine = (route: Route): boolean => route.reduce((sum, fixes) => sum + fixes.length, 0) > 1;

function toRun({ activity, gear, labels }: Chosen, whole: Route, zone: Zone): RunData {
  const { id, type, name, description, distanceM } = activity;
  const route = hasLine(whole) ? crop(whole, activity) : [];
  const first = route[0]?.[0];
  const startedAt = first?.t ?? activity.startedAt;
  const segments = first
    ? route.map((fixes, seq) => ({ seq, startedAt: fixes[0]!.t, endedAt: fixes.at(-1)!.t, fixes }))
    : [{ seq: 0, startedAt, endedAt: startedAt + activity.elapsedMs, fixes: [] }];
  return {
    run: {
      id, type, name, description, labels, gear, status: 'finished', startedAt, endedAt: segments.at(-1)!.endedAt,
      utcOffsetMin: zone.utcOffsetMin(startedAt), timeZone: zone.name,
      elapsedMs: segments.reduce((sum, segment) => sum + segment.endedAt - segment.startedAt, 0),
      distanceM, movingS: null, pointCount: route.reduce((sum, fixes) => sum + fixes.length, 0),
    },
    segments,
  };
}

/** As Draf calculates them. Those of Strava when that is impossible, and without GPS. */
function figuresOf(data: RunData): Figures {
  const own = { distanceM: data.run.distanceM, movingS: null };
  try {
    const analysis = analyzeRun(data);
    return analysis ? { distanceM: analysis.distanceM, movingS: analysis.movingS } : own;
  } catch {
    return own;
  }
}

/** Deletes what is left of a restore or import, one activity at a time, so that the screen keeps responding. */
export async function discardSlowly(store: Pick<BackupStore, 'discardNext' | 'shrink'>, pause: () => Promise<void>): Promise<void> {
  while (store.discardNext()) await pause();
  try {
    store.shrink();
  } catch {
    // The next import uses the room.
  }
}

/**
 * Adds the chosen activities. They stay hidden until the end: when it throws a StravaError, nothing was added. A damaged route or photo is
 * counted and skipped.
 */
export async function importActivities(
  store: Store, chosen: readonly Chosen[], files: StravaFiles, zone: Zone,
  { onProgress, isCancelled, pause }: { onProgress: (done: number, total: number) => void; isCancelled: () => boolean; pause: () => Promise<void> },
): Promise<ImportResult> {
  const result: ImportResult = { added: 0, failed: 0, failedPhotos: 0 };

  /** Only the storage of the phone can make these fail. */
  function write(step: () => void): void {
    try {
      step();
    } catch {
      throw new StravaError('noSpace');
    }
  }
  /** Null when the file is damaged. */
  async function read<T>(file: Promise<T>): Promise<T | null> {
    try {
      return await file;
    } catch (error) {
      if (error instanceof StravaError) throw error;
      return null;
    }
  }
  function check(): void {
    if (isCancelled()) throw new StravaError('cancelled');
  }

  try {
    await discardSlowly(store, pause);
    for (const [i, one] of chosen.entries()) {
      onProgress(i, chosen.length);
      await pause();
      check();
      const { id, file, photos } = one.activity;
      const route = file === null ? [] : await read(files.route(file));
      if (route === null) {
        result.failed++;
        continue;
      }
      const data = toRun(one, route, zone);
      write(() => store.addRestored(data, false, figuresOf(data)));
      const images: string[] = [];
      for (const photo of photos) {
        check();
        const image = await read(files.photo(photo));
        if (image === null) result.failedPhotos++;
        else images.push(image);
      }
      if (images.length > 0) write(() => store.addRestoredImages(id, images));
      result.added++;
    }
    check();
    write(() => store.commitRestored());
  } catch (error) {
    try {
      await discardSlowly(store, pause);
    } catch {
      // They stay hidden, and are removed after the next start.
    }
    throw error;
  }
  onProgress(chosen.length, chosen.length);
  return result;
}
