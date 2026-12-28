import { speedOf } from '../activityType';
import type { TrackPoint } from './analyze';

export type ChartRow = {
  km: number;
  pace: number | null;
  ele: number | null;
};

const mean = (values: (number | null)[]): number | null => {
  const present = values.filter((v): v is number => v !== null);
  return present.length ? present.reduce((a, b) => a + b, 0) / present.length : null;
};

/** Averages points into about `target` rows and leaves a gap between segments (pauses). */
export function toChartRows(points: TrackPoint[], target = 500): ChartRow[] {
  const size = Math.max(1, Math.ceil(points.length / target));
  const rows: ChartRow[] = [];
  let bucket: TrackPoint[] = [];
  points.forEach((point, i) => {
    bucket.push(point);
    const next = points[i + 1];
    const segmentEnds = next !== undefined && next.segment !== point.segment;
    if (bucket.length < size && !segmentEnds && next !== undefined) return;
    rows.push({
      km: bucket.reduce((a, p) => a + p.distanceM, 0) / bucket.length / 1000,
      pace: mean(bucket.map((p) => p.paceSPerKm)),
      ele: mean(bucket.map((p) => p.ele)),
    });
    bucket = [];
    if (segmentEnds) rows.push({ km: point.distanceM / 1000, pace: null, ele: null });
  });
  return rows;
}

export function niceTicks(min: number, max: number, steps: number[], count = 5): number[] {
  const step = steps.find((s) => (max - min) / s <= count) ?? steps[steps.length - 1]!;
  const ticks: number[] = [];
  for (let i = Math.ceil(min / step); i * step <= max + 1e-9; i++) ticks.push(i * step);
  return ticks;
}

/** The 2nd and 98th percentile, so that a standstill does not flatten the chart. */
function percentiles(values: (number | null)[]): [number, number] | null {
  const sorted = values.filter((value) => value !== null).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const at = (q: number) => sorted[Math.round(q * (sorted.length - 1))]!;
  return [at(0.02), at(0.98)];
}

/** Pace axis limits. */
export function paceDomain(rows: (Pick<ChartRow, 'pace'> & Partial<ChartRow>)[]): [number, number] | null {
  const range = percentiles(rows.map((row) => row.pace));
  return range && [Math.max(0, Math.floor((range[0] - 15) / 30) * 30), Math.ceil((range[1] + 15) / 30) * 30];
}

/** The same rows with the pace of a shorter distance, such as 100 m. */
export const toPaceRows = <Row extends Pick<ChartRow, 'pace'>>(rows: Row[], paceM: number): Row[] =>
  paceM === 1000 ? rows : rows.map((row) => ({ ...row, pace: row.pace === null ? null : (row.pace * paceM) / 1000 }));

export type SpeedRow = { km: number; speed: number | null };

/** The same rows in km/h. */
export const toSpeedRows = (rows: Pick<ChartRow, 'km' | 'pace'>[]): SpeedRow[] =>
  rows.map(({ km, pace }) => ({ km, speed: speedOf(pace) }));

/** In km/h, from the same percentiles as the pace. */
export function speedDomain(rows: SpeedRow[]): [number, number] | null {
  const range = percentiles(rows.map((row) => row.speed));
  return range && [Math.max(0, Math.floor((range[0] - 1) / 5) * 5), Math.ceil((range[1] + 1) / 5) * 5];
}

export const SPEED_STEPS = [1, 2, 5, 10, 20, 50];

/** Elevation axis with at least a 20 m range, so a flat run does not look hilly. */
export function elevationDomain(rows: (Pick<ChartRow, 'ele'> & Partial<ChartRow>)[]): [number, number] | null {
  let min = Infinity;
  let max = -Infinity;
  for (const { ele } of rows) {
    if (ele === null) continue;
    min = Math.min(min, ele);
    max = Math.max(max, ele);
  }
  if (min === Infinity) return null;
  const low = Math.floor((min - 5) / 5) * 5;
  return [low, Math.ceil(Math.max(max + 5, low + 20) / 5) * 5];
}

/** Splits the rows where a value is missing, so that a line never crosses a gap. */
export function toLines<K extends string>(rows: ({ km: number } & Record<K, number | null>)[], value: K): { km: number; value: number }[][] {
  const lines: { km: number; value: number }[][] = [[]];
  for (const row of rows) {
    const present = row[value];
    if (present === null) lines.push([]);
    else lines.at(-1)!.push({ km: row.km, value: present });
  }
  return lines.filter((line) => line.length > 1);
}
