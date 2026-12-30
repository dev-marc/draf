import type { TrackPoint } from './analyze';

export type RoutePoint = Pick<TrackPoint, 'lat' | 'lon' | 'segment'>;

export type Route = {
  /** One SVG `points` attribute per segment. */
  lines: string[];
  start: [number, number];
  finish: [number, number];
};

/** Equirectangular projection fitted into a square box, north up. `area` are the points that must fit, when `points` are only a part of them. */
export function projectRoute(points: RoutePoint[], size = 1000, pad = 40, area = points): Route | null {
  if (area.length < 2 || points.length === 0) return null;
  let latSum = 0;
  for (const p of area) latSum += p.lat;
  const k = Math.cos(((latSum / area.length) * Math.PI) / 180);
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of area) {
    minX = Math.min(minX, p.lon * k);
    maxX = Math.max(maxX, p.lon * k);
    minY = Math.min(minY, -p.lat);
    maxY = Math.max(maxY, -p.lat);
  }
  const span = Math.max(maxX - minX, maxY - minY);
  if (span === 0) return null;
  const scale = (size - 2 * pad) / span;
  const offsetX = (size - (maxX - minX) * scale) / 2;
  const offsetY = (size - (maxY - minY) * scale) / 2;
  const project = (p: RoutePoint): [number, number] => [
    Math.round((offsetX + (p.lon * k - minX) * scale) * 10) / 10,
    Math.round((offsetY + (-p.lat - minY) * scale) * 10) / 10,
  ];
  const segments = new Map<number, string[]>();
  for (const p of points) {
    const line = segments.get(p.segment) ?? [];
    line.push(project(p).join(','));
    segments.set(p.segment, line);
  }
  return {
    lines: [...segments.values()].map((line) => line.join(' ')),
    start: project(points[0]!),
    finish: project(points[points.length - 1]!),
  };
}

export type Coordinates = [lon: number, lat: number];

/** One line per segment, so that a pause is never drawn. */
export function routeLines(points: RoutePoint[]): Coordinates[][] {
  const lines = new Map<number, Coordinates[]>();
  for (const p of points) {
    const line = lines.get(p.segment) ?? [];
    line.push([p.lon, p.lat]);
    lines.set(p.segment, line);
  }
  return [...lines.values()].filter((line) => line.length > 1);
}

/** Half of the smallest area to show, in degrees of latitude: about 100 m. */
const MIN_HALF_SPAN = 0.001;

/** The area around the route: west, south, east, north. A very short route still gets some surroundings. */
export function routeBounds(points: RoutePoint[]): [number, number, number, number] {
  let [west, south, east, north] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const { lat, lon } of points) {
    west = Math.min(west, lon);
    east = Math.max(east, lon);
    south = Math.min(south, lat);
    north = Math.max(north, lat);
  }
  const [lon, lat] = [(west + east) / 2, (south + north) / 2];
  const x = Math.max((east - west) / 2, MIN_HALF_SPAN / Math.max(0.1, Math.cos((lat * Math.PI) / 180)));
  const y = Math.max((north - south) / 2, MIN_HALF_SPAN);
  return [lon - x, lat - y, lon + x, lat + y];
}
