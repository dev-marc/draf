import { isActivityType, type ActivityType } from '../activityType';
import { paceSPerKm, type Analysis, type Split } from '../analysis/analyze';
import { paceDomain, toChartRows, toLines, type ChartRow } from '../analysis/chart';
import type { RoutePoint } from '../analysis/route';
import { nameOf } from '../runName';
import type { RunSummary } from '../types';
import { showsHeights, showsPace, type ShareChoices } from './choices';
import { evenRoute, SHAPE_SIZE, toShape } from './shape';
import { hasLine } from './trim';

/** Goes up when an older page cannot show the data. */
const VERSION = 2;

type Place = [lat: number, lon: number];

/**
 * What a shared link shows. It is encrypted before it leaves the phone. A part that is off is not there at all; the type
 * is always there. Never add the
 * device, nor anything that says where the hidden parts of the route are.
 */
export type SharedRun = {
  version: typeof VERSION;
  /** Always there, except in links from before Draf 1.3. */
  type?: ActivityType;
  name?: string;
  /** Can have more than one line. */
  description?: string;
  /** On the clock of the place where the run was: 2026-12-20 and 09:30. */
  date?: string;
  time?: string;
  distanceM?: number;
  moving?: { s: number; paceSPerKm: number | null };
  total?: { s: number; paceSPerKm: number | null };
  elevation?: { gainM: number | null; lossM: number | null };
  splits?: (Pick<Split, 'index' | 'distanceM' | 'durationS'> & { elevationGainM?: number | null })[];
  /** Of the whole run, without places. */
  paces?: { km: number; pace: number | null }[];
  heights?: { km: number; ele: number | null }[];
  /** Only the visible part, one line for each segment. A run has a route, a shape, or neither when it is too short. */
  route?: Place[][];
  shape?: [x: number, y: number][][];
};

const round = (value: number, decimals: number): number => Number(value.toFixed(decimals));
const orNull = (value: number | null, decimals: number) => (value === null ? null : round(value, decimals));

/** The points of the route must not tell a time that is off. See evenly. */
const EVEN_M = 10;

function toRoute(visible: RoutePoint[]): Place[][] {
  const lines = new Map<number, Place[]>();
  for (const { lat, lon, segment } of evenRoute(visible, EVEN_M)) {
    const line = lines.get(segment) ?? [];
    // Six decimals are about 10 cm.
    line.push([round(lat, 6), round(lon, 6)]);
    lines.set(segment, line);
  }
  return [...lines.values()].filter((line) => line.length > 1);
}

const MIN_STEP_KM = 0.02;
const MAX_ROWS = 400;
type Row = { km: number; value: number | null };

/**
 * The rows of the chart are at equal times, so their number and places would tell how long the run took. These are at round,
 * equal distances, from the start to `endKm` unless the values begin later or end sooner. A gap is a pause, and stays when
 * `gaps` is on.
 */
function evenRows(rows: ChartRow[], value: 'pace' | 'ele', gaps: boolean, endKm: number): Row[] {
  const lines = toLines(gaps ? rows : rows.filter((row) => row[value] !== null), value);
  const step = Math.max(MIN_STEP_KM, Math.ceil((endKm / MAX_ROWS) * 100) / 100);
  return lines.flatMap((line, n) => {
    const result: Row[] = n > 0 ? [{ km: line[0]!.km, value: null }] : [];
    const [from, to] = [line[0]!.km, line.at(-1)!.km];
    const last = Math.floor((endKm - to <= step ? endKm : to) / step);
    let i = 0;
    for (let k = n === 0 && from <= step ? 0 : Math.ceil(from / step); k <= last; k++) {
      const km = k * step;
      while (i + 2 < line.length && line[i + 1]!.km < km) i++;
      const [a, b] = [line[i]!, line[i + 1]!];
      const part = b.km > a.km ? Math.min(1, Math.max(0, (km - a.km) / (b.km - a.km))) : 0;
      result.push({ km, value: a.value + (b.value - a.value) * part });
    }
    return result;
  });
}

/** Within the limits of the chart: how slow a standstill was would tell how long it took. */
function evenPaces(rows: ChartRow[], endKm: number): Row[] {
  const [min, max] = paceDomain(rows) ?? [0, 0];
  return evenRows(rows.map((row) => ({ ...row, pace: row.pace === null ? null : Math.min(max, Math.max(min, row.pace)) })), 'pace', true, endKm);
}

/** With the same figures as the activity page. */
export function toSharedRun(run: RunSummary, analysis: Analysis, visible: RoutePoint[], choices: ShareChoices): SharedRun {
  const local = new Date(run.startedAt + run.utcOffsetMin * 60_000).toISOString();
  const rows = toChartRows(analysis.points);
  const endKm = analysis.distanceM / 1000;
  const hasTime = choices.moving || choices.total;
  // Field by field, so that a new field of the analysis is not shared by accident.
  return {
    version: VERSION,
    type: run.type,
    ...(choices.name && { name: nameOf(run) }),
    ...(choices.description && run.description !== null && { description: run.description }),
    ...(choices.date && { date: local.slice(0, 10) }),
    ...(choices.time && { time: local.slice(11, 16) }),
    ...(choices.distance && { distanceM: run.distanceM }),
    ...(choices.moving && { moving: { s: analysis.movingS, paceSPerKm: paceSPerKm(analysis.movingS, run.distanceM) } }),
    ...(choices.total && {
      total: { s: Math.floor(run.elapsedMs / 1000), paceSPerKm: paceSPerKm(run.elapsedMs / 1000, run.distanceM) },
    }),
    ...(choices.elevation && { elevation: { gainM: analysis.elevationGainM, lossM: analysis.elevationLossM } }),
    ...(showsPace(choices) && {
      splits: analysis.splits.map(({ index, distanceM, durationS, elevationGainM }) => ({
        index, distanceM, durationS, ...(choices.elevation && { elevationGainM }),
      })),
      paces: evenPaces(rows, endKm).map(({ km, value }) => ({ km: round(km, 3), pace: orNull(value, 1) })),
    }),
    ...(showsHeights(choices) && { heights: evenRows(rows, 'ele', hasTime, endKm).map(({ km, value }) => ({ km: round(km, 3), ele: orNull(value, 1) })) }),
    ...(hasLine(visible) && (choices.map ? { route: toRoute(visible) } : { shape: toShape(visible) })),
  };
}

type Check = (value: unknown) => boolean;
const number = (min: number, max: number): Check => (value) => typeof value === 'number' && value >= min && value <= max;
const nullable = (check: Check): Check => (value) => value === null || check(value);
const optional = (check: Check): Check => (value) => value === undefined || check(value);
const text = (pattern: RegExp): Check => (value) => typeof value === 'string' && pattern.test(value);
const list = (max: number, check: Check): Check => (value) => Array.isArray(value) && value.length <= max && value.every(check);
const pair = (first: Check, second: Check): Check => (value) =>
  Array.isArray(value) && value.length === 2 && first(value[0]) && second(value[1]);
const object = (fields: Record<string, Check>): Check => (value) =>
  typeof value === 'object' && value !== null
  && Object.entries(fields).every(([name, check]) => check((value as Record<string, unknown>)[name]));

const amount = number(0, 1e9);
const height = number(-1e5, 1e5);
const inShape = number(0, SHAPE_SIZE);
const lines = (place: Check): Check => list(10_000, list(1_000_000, place));
const route = lines(pair(number(-90, 90), number(-180, 180)));
const figures = object({ s: amount, paceSPerKm: nullable(amount) });

const isSharedRun = object({
  version: (value) => value === VERSION,
  name: optional(text(/^.{1,200}$/su)),
  description: optional(text(/^.{1,2000}$/su)),
  date: optional((value) => text(/^\d{4}-\d\d-\d\d$/)(value) && !Number.isNaN(Date.parse(value as string))),
  time: optional(text(/^([01]\d|2[0-3]):[0-5]\d$/)),
  distanceM: optional(amount),
  moving: optional(figures),
  total: optional(figures),
  elevation: optional(object({ gainM: nullable(amount), lossM: nullable(amount) })),
  splits: optional(list(10_000, object({
    index: amount, distanceM: amount, durationS: amount, elevationGainM: optional(nullable(amount)),
  }))),
  paces: optional(list(10_000, object({ km: amount, pace: nullable(amount) }))),
  heights: optional(list(10_000, object({ km: amount, ele: nullable(height) }))),
  route: optional(route),
  shape: optional(lines(pair(inShape, inShape))),
});

/** What versions of Draf before 1.2 shared. */
type FirstSharedRun = {
  version: 1;
  distanceM: number; elapsedS: number; movingS: number; paceSPerKm: number | null; movingPaceSPerKm: number | null;
  elevationGainM: number | null; elevationLossM: number | null;
  splits: Split[]; chart: ChartRow[]; route: Place[][];
};
const isFirstSharedRun = object({
  version: (value) => value === 1,
  distanceM: amount, elapsedS: amount, movingS: amount, paceSPerKm: nullable(amount), movingPaceSPerKm: nullable(amount),
  elevationGainM: nullable(amount), elevationLossM: nullable(amount),
  splits: list(10_000, object({ index: amount, distanceM: amount, durationS: amount, elevationGainM: nullable(amount) })),
  chart: list(10_000, object({ km: amount, pace: nullable(amount), ele: nullable(height) })),
  route,
});

const fromFirst = (run: FirstSharedRun): SharedRun => ({
  version: VERSION,
  distanceM: run.distanceM,
  moving: { s: run.movingS, paceSPerKm: run.movingPaceSPerKm },
  total: { s: run.elapsedS, paceSPerKm: run.paceSPerKm },
  elevation: { gainM: run.elevationGainM, lossM: run.elevationLossM },
  splits: run.splits,
  paces: run.chart.map(({ km, pace }) => ({ km, pace })),
  heights: run.chart.map(({ km, ele }) => ({ km, ele })),
  ...(run.route.length > 0 && { route: run.route }),
});

/** Null when the text is not a shared run. Anyone can make a link, so the page cannot trust what is in it. */
export function parseSharedRun(text: string): SharedRun | null {
  try {
    const value: unknown = JSON.parse(text);
    if (isFirstSharedRun(value)) return fromFirst(value as FirstSharedRun);
    if (!isSharedRun(value)) return null;
    const { type, ...rest } = value as SharedRun;
    // The type can also be one that this page does not know yet.
    return isActivityType(type) ? { ...rest, type } : rest;
  } catch {
    return null;
  }
}

/** Back to points for the map. */
export const routePoints = (route: Place[][]): RoutePoint[] =>
  route.flatMap((line, segment) => line.map(([lat, lon]) => ({ lat, lon, segment })));
