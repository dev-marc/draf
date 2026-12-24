import type { TrackPoint } from './analyze';

export type Route = {
  /** One SVG `points` attribute per segment. */
  lines: string[];
  start: [number, number];
  finish: [number, number];
};

/** Equirectangular projection fitted into a square box, north up. */
export function projectRoute(points: TrackPoint[], size = 1000, pad = 40): Route | null {
  if (points.length < 2) return null;
  let latSum = 0;
  for (const p of points) latSum += p.lat;
  const k = Math.cos(((latSum / points.length) * Math.PI) / 180);
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of points) {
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
  const project = (p: TrackPoint): [number, number] => [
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
