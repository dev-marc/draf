import { paceSPerKm, type Analysis, type Split } from '../analysis/analyze';
import { toChartRows, type ChartRow } from '../analysis/chart';
import type { RoutePoint } from '../analysis/route';
import type { RunSummary } from '../types';
import { hasLine } from './trim';

/** Goes up when an older page cannot show the data. */
const VERSION = 1;

/**
 * What a shared link shows. It is encrypted before it leaves the phone. Never add a date, a time of day, a name or
 * the device, nor anything that says where the hidden parts of the route are.
 */
export type SharedRun = {
  version: typeof VERSION;
  distanceM: number;
  elapsedS: number;
  movingS: number;
  paceSPerKm: number | null;
  movingPaceSPerKm: number | null;
  elevationGainM: number | null;
  elevationLossM: number | null;
  splits: Split[];
  /** Of the whole run, without places. */
  chart: ChartRow[];
  /** Only the visible part: latitude and longitude, one line for each segment. Empty without a map. */
  route: [lat: number, lon: number][][];
};

const round = (value: number, decimals: number): number => Number(value.toFixed(decimals));
const orNull = (value: number | null, decimals: number) => (value === null ? null : round(value, decimals));

/** With the same figures as the activity page. */
export function toSharedRun(run: RunSummary, analysis: Analysis, visible: RoutePoint[]): SharedRun {
  const lines = new Map<number, [number, number][]>();
  if (hasLine(visible)) {
    for (const { lat, lon, segment } of visible) {
      const line = lines.get(segment) ?? [];
      // Six decimals are about 10 cm.
      line.push([round(lat, 6), round(lon, 6)]);
      lines.set(segment, line);
    }
  }
  return {
    version: VERSION,
    distanceM: run.distanceM,
    elapsedS: Math.floor(run.elapsedMs / 1000),
    movingS: analysis.movingS,
    paceSPerKm: paceSPerKm(run.elapsedMs / 1000, run.distanceM),
    movingPaceSPerKm: analysis.movingPaceSPerKm,
    elevationGainM: analysis.elevationGainM,
    elevationLossM: analysis.elevationLossM,
    // Field by field, so that a new field of the analysis is not shared by accident.
    splits: analysis.splits.map(({ index, distanceM, durationS, elevationGainM }) => ({ index, distanceM, durationS, elevationGainM })),
    chart: toChartRows(analysis.points).map(({ km, pace, ele }) => ({ km: round(km, 3), pace: orNull(pace, 1), ele: orNull(ele, 1) })),
    route: [...lines.values()].filter((line) => line.length > 1),
  };
}

type Check = (value: unknown) => boolean;
const number = (min: number, max: number): Check => (value) => typeof value === 'number' && value >= min && value <= max;
const nullable = (check: Check): Check => (value) => value === null || check(value);
const list = (max: number, check: Check): Check => (value) => Array.isArray(value) && value.length <= max && value.every(check);
const object = (fields: Record<string, Check>): Check => (value) =>
  typeof value === 'object' && value !== null
  && Object.entries(fields).every(([name, check]) => check((value as Record<string, unknown>)[name]));

const amount = number(0, 1e9);
const height = number(-1e5, 1e5);
const lat = number(-90, 90);
const lon = number(-180, 180);
const isSharedRun = object({
  version: (value) => value === VERSION,
  distanceM: amount,
  elapsedS: amount,
  movingS: amount,
  paceSPerKm: nullable(amount),
  movingPaceSPerKm: nullable(amount),
  elevationGainM: nullable(amount),
  elevationLossM: nullable(amount),
  splits: list(10_000, object({ index: amount, distanceM: amount, durationS: amount, elevationGainM: nullable(amount) })),
  chart: list(10_000, object({ km: amount, pace: nullable(amount), ele: nullable(height) })),
  route: list(10_000, list(1_000_000, (place) => Array.isArray(place) && place.length === 2 && lat(place[0]) && lon(place[1]))),
});

/** Null when the text is not a shared run. Anyone can make a link, so the page cannot trust what is in it. */
export function parseSharedRun(text: string): SharedRun | null {
  try {
    const value: unknown = JSON.parse(text);
    return isSharedRun(value) ? (value as SharedRun) : null;
  } catch {
    return null;
  }
}

/** Back to points for the map. */
export const routePoints = (route: SharedRun['route']): RoutePoint[] =>
  route.flatMap((line, segment) => line.map(([lat, lon]) => ({ lat, lon, segment })));
