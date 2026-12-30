import { describe, expect, it } from 'vitest';
import {
  axisStep, chartPoints, firstMonth, groupRuns, labelTotals, periodOf, rateType, runsOf, runsSince, startOf, totalsOf, typesOf, typeTotals, weekOf,
} from '../../src/core/statistics';
import type { RunSummary } from '../../src/core/types';
import { formatMediumDay, formatWeek } from '../../src/ui/format';

const month = (year: number, number: number) => year * 12 + number - 1;
const day = (year: number, number: number, date: number, hour = 12) => Date.UTC(year, number - 1, date, hour);
const run = (startedAt: number, over: Partial<RunSummary> = {}): RunSummary => ({
  id: String(startedAt), type: 'road', startedAt, endedAt: startedAt + 1, utcOffsetMin: 0, elapsedMs: 1_800_000, distanceM: 5000, movingS: 1800, pointCount: 10,
  labels: [], gear: null, ...over,
} as RunSummary);
const weekAt = (at: number, offset = 0) => weekOf(periodOf('week', at, offset));

describe('the month of a run', () => {
  const midnight = Date.UTC(2026, 11, 31, 23, 30);
  it('is the one on the clock where the run started', () => {
    expect(periodOf('month', midnight, 0)).toBe(month(2026, 12));
    expect(periodOf('month', midnight, 60)).toBe(month(2027, 1));
    expect(periodOf('month', Date.UTC(2027, 0, 1, 0, 30), -60)).toBe(month(2026, 12));
  });
  it('can be turned back into its first day', () => {
    expect(startOf('month', month(2028, 2))).toBe(Date.UTC(2028, 1, 1));
  });
});

it('writes a short date in both languages, by the local time of the run', () => {
  const at = Date.UTC(2026, 11, 22, 23, 30);
  expect([formatMediumDay(at, 60, 'en-GB'), formatMediumDay(at, 0, 'en-GB'), formatMediumDay(at, 60, 'nl-NL')]).toEqual(['23 Dec 2026', '22 Dec 2026', '23 dec 2026']);
});

describe('the week of a run', () => {
  it('is that of ISO 8601, also around New Year', () => {
    const week1 = { number: 1, year: 2026, monday: Date.UTC(2025, 11, 29), sunday: Date.UTC(2026, 0, 4) };
    expect([weekAt(day(2025, 12, 31)), weekAt(day(2026, 1, 4))]).toEqual([week1, week1]);
    expect(weekAt(day(2026, 12, 28))).toMatchObject({ number: 53, year: 2026 });
    expect(weekAt(day(2027, 1, 3))).toMatchObject({ number: 53, year: 2026 });
    expect(weekAt(day(2027, 1, 4))).toMatchObject({ number: 1, year: 2027 });
    expect(weekAt(day(2021, 1, 1))).toMatchObject({ number: 53, year: 2020 });
    expect(weekAt(day(1969, 12, 28))).toMatchObject({ number: 52, year: 1969 });
  });
  it('ends on Sunday at midnight, on the clock where the run started', () => {
    // Sunday 20 December, 23:30 in Kolkata.
    const sunday = Date.UTC(2026, 11, 20, 18, 0);
    expect(weekAt(sunday, 330).sunday).toBe(Date.UTC(2026, 11, 20));
    expect(weekAt(sunday + 30 * 60_000, 330).monday).toBe(Date.UTC(2026, 11, 21));
  });
  it('shows a month and a year once if they are the same', () => {
    const dates = (at: number, locale: string) => formatWeek(weekAt(at).monday, weekAt(at).sunday, locale);
    expect(dates(day(2026, 12, 23), 'en-GB')).toBe('21 – 27 Dec 2026');
    expect(dates(day(2026, 12, 3), 'nl-NL')).toBe('30 nov – 6 dec 2026');
    expect(dates(day(2026, 1, 1), 'en-GB')).toBe('29 Dec 2025 – 4 Jan 2026');
  });
});

it('starts each period on the right month', () => {
  const december = month(2026, 12);
  expect([firstMonth('year', december), firstMonth('months12', december), firstMonth('years5', december), firstMonth('all', december)])
    .toEqual([month(2026, 1), month(2026, 1), month(2022, 1), null]);
  const march = month(2026, 3);
  expect([firstMonth('year', march), firstMonth('months12', march)]).toEqual([month(2026, 1), month(2025, 4)]);
});

it('filters on the month in which a run started there, also in a week that is partly outside it', () => {
  const runs = [run(day(2026, 1, 1)), run(day(2025, 12, 31)), run(Date.UTC(2025, 11, 31, 23, 30), { utcOffsetMin: 60 })];
  expect(runsSince(runs, month(2026, 1))).toEqual([runs[0], runs[2]]);
  expect(runsSince(runs, null)).toEqual(runs);
  expect(groupRuns(runsSince(runs, month(2026, 1)), 'week').map(({ totals }) => totals.count)).toEqual([2]);
});

describe('totals', () => {
  const at = day(2026, 12, 5);
  it('weigh the pace by distance', () => {
    // 10 km in 50 minutes and 2 km in 14 minutes: 64 minutes for 12 km. The average of 5:00 and 7:00 would be 6:00.
    expect(totalsOf([run(at, { distanceM: 10_000, movingS: 3000 }), run(at, { distanceM: 2000, movingS: 840 })]))
      .toEqual({ count: 2, distanceM: 12_000, movingS: 3840, paceSPerKm: 320 });
  });
  it('count the moving time, not the total time', () => {
    expect(totalsOf([run(at, { elapsedMs: 9_000_000 })])).toMatchObject({ movingS: 1800, paceSPerKm: 360 });
  });
  it('count the time of a run without distance, but not in the pace', () => {
    expect(totalsOf([run(at), run(at, { distanceM: 0, movingS: 600 })])).toMatchObject({ movingS: 2400, paceSPerKm: 360 });
  });
  it('count only the distance of a run without a known moving time', () => {
    const unknown = run(at, { distanceM: 3000, movingS: null });
    expect(totalsOf([run(at), unknown])).toMatchObject({ distanceM: 8000, movingS: 1800, paceSPerKm: 360 });
    expect(totalsOf([unknown])).toMatchObject({ distanceM: 3000, movingS: null, paceSPerKm: null });
  });
  it('have no pace without distance', () => {
    expect(totalsOf([run(at, { distanceM: 0 })]).paceSPerKm).toBeNull();
    expect(totalsOf([])).toEqual({ count: 0, distanceM: 0, movingS: null, paceSPerKm: null });
  });
});

/** Newest first, as the store gives them. */
const RUNS = [
  run(day(2026, 12, 28), { distanceM: 7000 }), run(day(2026, 12, 2), { type: 'cycling', distanceM: 40_000, movingS: 5400 }),
  run(day(2026, 10, 14), { movingS: null }), run(day(2025, 12, 31), { distanceM: 3000 }),
];

it.each(['month', 'week'] as const)('groups by %s, the newest first, and adds up to the total', (unit) => {
  const groups = groupRuns(RUNS, unit);
  expect(groups.flatMap(({ runs }) => runs)).toEqual(RUNS);
  const periods = groups.map(({ period }) => period);
  expect(periods).toEqual([...periods].sort((a, b) => b - a));
  expect(groups.map(({ totals }) => totals.count)).toEqual(unit === 'month' ? [2, 1, 1] : [1, 1, 1, 1]);
  const total = totalsOf(RUNS);
  expect(groups.reduce((sum, { totals }) => sum + totals.distanceM, 0)).toBe(total.distanceM);
  expect(groups.reduce((sum, { totals }) => sum + (totals.movingS ?? 0), 0)).toBe(total.movingS);
});

describe('the points of the chart', () => {
  const december = month(2026, 12);
  it('are the figures of the groups, and 0 in between', () => {
    const points = chartPoints(groupRuns(RUNS, 'month'), 'month', null, december);
    expect(points.map(({ period }) => period)).toEqual(Array.from({ length: 13 }, (_, i) => month(2025, 12) + i));
    expect(points.at(-1)).toEqual({ period: december, distanceM: 47_000, movingS: 7200 });
    expect(points.at(-2)).toEqual({ period: december - 1, distanceM: 0, movingS: 0 });
    // The time of the only one is not known.
    expect(points.at(-3)).toEqual({ period: december - 2, distanceM: 5000, movingS: null });
  });
  it('start at the chosen period, with the week that has its first day', () => {
    const now = periodOf('week', day(2026, 12, 29), 0);
    const points = chartPoints(groupRuns(RUNS.slice(0, 1), 'week'), 'week', month(2022, 1), now);
    expect(weekOf(points[0]!.period).monday).toBe(Date.UTC(2021, 11, 27));
    expect([points.length, points.at(-1)]).toEqual([262, { period: now, distanceM: 7000, movingS: 1800 }]);
  });
  it('can be one, and go on when a run is later than now', () => {
    const groups = groupRuns(RUNS.slice(0, 2), 'month');
    expect(chartPoints(groups, 'month', null, december)).toHaveLength(1);
    expect(chartPoints(groups, 'month', null, december - 2).map(({ distanceM }) => distanceM)).toEqual([0, 0, 47_000]);
  });
});

it.each([[0, 1], [0.7, 0.25], [2.9, 1], [3, 1], [82.35, 30], [100, 40], [0.3, 0.1], [1500, 500], [30, 10], [27.1, 10]])('has a neat scale of three steps up to %d', (max, step) => {
  expect(axisStep(max, 3)).toBeCloseTo(step, 10);
});

it('uses one unit for all types, and the speed when they differ', () => {
  expect([rateType(['road', 'trail', 'walking']), rateType(['swimming']), rateType(['cycling', 'mountainbiking'])]).toEqual(['road', 'swimming', 'cycling']);
  expect([rateType(['road', 'cycling']), rateType(['road', 'swimming'])]).toEqual(['cycling', 'cycling']);
});

it('has the types and labels that occur, the longest distance first', () => {
  expect(typesOf(RUNS)).toEqual(['road', 'cycling']);
  expect(typeTotals(RUNS)).toEqual([{ type: 'cycling', distanceM: 40_000, count: 1 }, { type: 'road', distanceM: 15_000, count: 3 }]);
  const at = day(2026, 12, 5);
  const labelled = [run(at, { labels: ['Hills'] }), run(at, { labels: ['draf:race', 'hills'], distanceM: 6000 }), run(at, { labels: ['Long'], distanceM: 20_000 }), run(at)];
  expect(labelTotals(labelled)).toEqual([
    { label: 'Long', distanceM: 20_000, count: 1 }, { label: 'Hills', distanceM: 11_000, count: 2 }, { label: 'draf:race', distanceM: 6000, count: 1 },
  ]);
  expect(runsOf(labelled, { of: 'label', label: 'HILLS' })).toEqual(labelled.slice(0, 2));
});

it('finds the runs of a type and of a piece of gear', () => {
  const gear = { id: 'b', kind: 'bike', name: null, startKm: 0, isHidden: false, changedAt: 1 } as const;
  const runs = [run(1, { gear }), run(2, { type: 'trail', gear: { ...gear, id: 'c' } }), run(3)];
  expect(runsOf(runs, { of: 'gear', id: 'b' })).toEqual([runs[0]]);
  expect(runsOf(runs, { of: 'type', type: 'trail' })).toEqual([runs[1]]);
});
