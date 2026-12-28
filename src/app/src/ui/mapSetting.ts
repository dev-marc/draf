import { store } from '../platform/recorder';

/** The setting for the map. Without it, nothing may contact OpenStreetMap until the runner asks for the map. */
export function mapSetting(): boolean {
  try {
    return store.alwaysShowsMap();
  } catch {
    return false;
  }
}

/**
 * For which recording the runner chose "Show once": its id, or `next` before the start. Outside the screen, because Android can
 * make that again meanwhile. When Android closes the app, the setting applies again.
 */
let once: string | null = null;

/** Before the start. The recording that follows takes it over. */
export const showMapNext = (): void => { once = 'next'; };
export const showsMapNext = (): boolean => mapSetting() || once === 'next';
/** On arriving at the start and on leaving it: the choice counts for one recording. */
export const forgetMapNext = (): void => { once = null; };

export const showMapOnce = (runId: string): void => { once = runId; };
export function showsMapOf(runId: string): boolean {
  if (once === 'next') once = runId;
  return mapSetting() || once === runId;
}

/** False when the storage is full. */
export function saveMapSetting(on: boolean): boolean {
  try {
    store.setAlwaysShowsMap(on);
    return true;
  } catch {
    return false;
  }
}
