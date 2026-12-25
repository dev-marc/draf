import type { TrackPoint } from '../analysis/analyze';
import { routeLines, type RoutePoint } from '../analysis/route';

/** What the runner can choose to cut off at each end, in metres. */
export const TRIM_CHOICES = [200, 400, 600, 800, 1000] as const;
export const DEFAULT_TRIM_M = 400;

const MAX_EXTRA_M = 100;
const MAX_CUT_M = 1000;

/** From 0 up to 1 for each end. Kept with the run, so that sharing it again does not reveal more. */
export type TrimExtra = { start: number; finish: number };

export type TrimmedRoute = {
  /** Cut off, and never uploaded. */
  start: RoutePoint[];
  visible: RoutePoint[];
  finish: RoutePoint[];
};

const cut = (chosenM: number, extra: number): number => Math.min(chosenM + extra * MAX_EXTRA_M, MAX_CUT_M);

/** The place at an exact distance between two points of the same segment. */
function between(a: TrackPoint, b: TrackPoint, distanceM: number): RoutePoint {
  const part = (distanceM - a.distanceM) / (b.distanceM - a.distanceM);
  return { lat: a.lat + (b.lat - a.lat) * part, lon: a.lon + (b.lon - a.lon) * part, segment: a.segment };
}

/** Splits the route by distance along it. Null as choice shares everything. */
export function trimRoute(points: TrackPoint[], chosenM: number | null, extra: TrimExtra): TrimmedRoute {
  if (chosenM === null) return { start: [], visible: points, finish: [] };
  const from = cut(chosenM, extra.start);
  const to = (points.at(-1)?.distanceM ?? 0) - cut(chosenM, extra.finish);
  if (from >= to) return { start: points, visible: [], finish: [] };

  const route: TrimmedRoute = { start: [], visible: [], finish: [] };
  points.forEach((point, i) => {
    const previous = points[i - 1];
    // The distance does not grow during a pause, so an end of the visible part is always within a segment.
    if (previous?.segment === point.segment) {
      if (previous.distanceM < from && point.distanceM > from) {
        const place = between(previous, point, from);
        route.start.push(place);
        route.visible.push(place);
      }
      if (previous.distanceM < to && point.distanceM > to) {
        const place = between(previous, point, to);
        route.visible.push(place);
        route.finish.push(place);
      }
    }
    const part = point.distanceM < from ? route.start : point.distanceM > to ? route.finish : route.visible;
    part.push(point);
  });
  return route;
}

/** Whether there is anything to draw. */
export const hasLine = (points: RoutePoint[]): boolean =>
  routeLines(points).some((line) => line.some(([lon, lat]) => lon !== line[0]![0] || lat !== line[0]![1]));
