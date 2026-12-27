// Only loaded after the runner agreed to the map. See RouteFrame.
import {
  LogManager, StaticMapImageManager, TransformRequestManager, type StyleSpecification,
} from '@maplibre/maplibre-react-native';
import type { MapView } from '../core/shareImage';
import { VERSION } from '../version';
import { mapColors } from '../ui/tokens';

/** Besides this, Draf only contacts its own server: see sharing.ts and cloud.ts. */
const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
/** OpenStreetMap has no tiles beyond this. */
export const MAX_ZOOM = 19;

// OpenStreetMap requires apps to say who they are, and blocks the default name of the HTTP library.
TransformRequestManager.addHeader({ id: 'user-agent', name: 'User-Agent', value: `Draf/${VERSION} (Android)` });
LogManager.setLogLevel('error');

export const MAP_STYLE: StyleSpecification = {
  version: 8,
  sources: { osm: { type: 'raster', tiles: [TILE_URL], tileSize: 256, maxzoom: MAX_ZOOM } },
  layers: [
    { id: 'background', type: 'background', paint: { 'background-color': mapColors.bg } },
    { id: 'osm', type: 'raster', source: 'osm' },
  ],
};

/** MapLibre reports a tile that does not load only in its log. One listener at a time: the last one. */
export function onTileFailed(listener: () => void): void {
  LogManager.onLog(({ level, message }) => {
    if (level === 'error' && message.includes('Failed to load tile')) listener();
    // Handled: not also to the JavaScript log. Android's own log on the phone does get it.
    return true;
  });
}

/** A picture of the map without anything on it, as a file in the cache. Never settles when the library fails without saying so. */
export async function mapPicture({ center, zoom }: MapView, units: number): Promise<string> {
  let fail = () => {};
  const failed = new Promise<never>((_, reject) => { fail = () => reject(new Error('tile_failed')); });
  // The log only arrives while a map is on the screen, or between these two.
  LogManager.start();
  onTileFailed(fail);
  try {
    return await Promise.race([
      failed,
      StaticMapImageManager.createImage({ mapStyle: MAP_STYLE, center, zoom, width: units, height: units, output: 'file', logo: false }),
    ]);
  } finally {
    LogManager.stop();
  }
}
