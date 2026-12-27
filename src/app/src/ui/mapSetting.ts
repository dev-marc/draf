import { store } from '../platform/recorder';

/** The setting for the map. Without it, nothing may contact OpenStreetMap until the runner asks for the map. */
export function mapSetting(): boolean {
  try {
    return store.alwaysShowsMap();
  } catch {
    return false;
  }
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
