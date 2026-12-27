import { routeLines, type RoutePoint } from './analysis/route';
import { hasLine } from './sharing/trim';

/** In pixels. The map is a square at the top. */
export const IMAGE = { width: 1080, height: 1920 } as const;
export const MAP_SIZE = IMAGE.width;

/** Between the route and the edges of the map. */
const PADDING = 150;
/** Of the map at zoom 0, in units of the map library. */
const WORLD = 512;
/** A very short route still gets some surroundings. */
const MAX_ZOOM = 17;

export type Place = { x: number; y: number };
export type MapView = { center: [lon: number, lat: number]; zoom: number };
export type ImageRoute = MapView & {
  /** One SVG `points` attribute for each segment, in pixels of the image. */
  lines: string[];
  start: Place;
  finish: Place;
};

/** Web Mercator, as in the map: the world is 1 wide and 1 high. */
const mercatorX = (lon: number): number => (lon + 180) / 360;
const mercatorY = (lat: number): number => {
  const sin = Math.sin((lat * Math.PI) / 180);
  return 0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI);
};
const latitudeOf = (y: number): number => (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI;

/**
 * Where the map and the route on it go. `visible` is only the part that is shared, so that the place of the map says
 * nothing about the hidden parts. `density` is the number of pixels in a unit of the map library. Null without a line.
 */
export function placeRoute(visible: RoutePoint[], density: number): ImageRoute | null {
  if (!hasLine(visible)) return null;
  const lines = routeLines(visible).map((line) => line.map(([lon, lat]): Place => ({ x: mercatorX(lon), y: mercatorY(lat) })));
  let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const { x, y } of lines.flat()) {
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  const middle = { x: (left + right) / 2, y: (top + bottom) / 2 };
  const fits = (MAP_SIZE - 2 * PADDING) / Math.max(right - left, bottom - top);
  const zoom = Math.min(Math.log2(fits / (WORLD * density)), MAX_ZOOM);
  const scale = WORLD * density * 2 ** zoom;
  const project = ({ x, y }: Place): Place => ({
    x: Math.round(((x - middle.x) * scale + MAP_SIZE / 2) * 10) / 10,
    y: Math.round(((y - middle.y) * scale + MAP_SIZE / 2) * 10) / 10,
  });
  return {
    center: [middle.x * 360 - 180, latitudeOf(middle.y)],
    zoom,
    lines: lines.map((line) => line.map(project).map(({ x, y }) => `${x},${y}`).join(' ')),
    start: project(lines[0]![0]!),
    finish: project(lines.at(-1)!.at(-1)!),
  };
}

/** The map library takes whole units. The background is therefore a little larger than the map, with the same middle. */
export function backgroundSize(density: number): { units: number; pixels: number } {
  const units = Math.ceil(MAP_SIZE / density);
  return { units, pixels: units * density };
}
