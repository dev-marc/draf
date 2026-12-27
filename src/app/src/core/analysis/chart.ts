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

/** Pace axis limits from the 2nd and 98th percentile, so a standstill does not flatten the chart. */
export function paceDomain(rows: (Pick<ChartRow, 'pace'> & Partial<ChartRow>)[]): [number, number] | null {
  const sorted = rows.flatMap((r) => (r.pace === null ? [] : [r.pace])).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const at = (q: number) => sorted[Math.round(q * (sorted.length - 1))]!;
  return [Math.max(0, Math.floor((at(0.02) - 15) / 30) * 30), Math.ceil((at(0.98) + 15) / 30) * 30];
}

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
export function toLines(rows: ChartRow[], value: 'pace' | 'ele'): { km: number; value: number }[][] {
  const lines: { km: number; value: number }[][] = [[]];
  for (const row of rows) {
    const present = row[value];
    if (present === null) lines.push([]);
    else lines.at(-1)!.push({ km: row.km, value: present });
  }
  return lines.filter((line) => line.length > 1);
}
