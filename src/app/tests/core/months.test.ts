import { describe, expect, it } from 'vitest';
import { momentIn, monthOf, monthRange, monthTotals } from '../../src/core/months';
import type { RunSummary } from '../../src/core/types';

const month = (year: number, number: number) => year * 12 + number - 1;
const run = (startedAt: number, over: Partial<RunSummary> = {}): RunSummary => ({
  id: String(startedAt), startedAt, endedAt: startedAt + 1, utcOffsetMin: 0, elapsedMs: 1_800_000, distanceM: 5000, movingS: 1800, pointCount: 10, ...over,
} as RunSummary);

describe('the month of a run', () => {
  const midnight = Date.UTC(2026, 11, 31, 23, 30);
  it('is the one on the clock where the run started', () => {
    expect(monthOf(midnight, 0)).toBe(month(2026, 12));
    expect(monthOf(midnight, 60)).toBe(month(2027, 1));
    expect(monthOf(Date.UTC(2027, 0, 1, 0, 30), -60)).toBe(month(2026, 12));
  });
  it('can be turned back into a date in that month', () => {
    for (const m of [month(2026, 1), month(2026, 12), month(2028, 2)]) expect(monthOf(momentIn(m), 0)).toBe(m);
  });
});

it('goes from the first run up to the current month, also without runs or with a run in the future', () => {
  const now = month(2026, 12);
  expect(monthRange([], now)).toEqual({ first: now, last: now });
  expect(monthRange([run(Date.UTC(2026, 8, 3)), run(Date.UTC(2025, 10, 3))], now)).toEqual({ first: month(2025, 11), last: now });
  expect(monthRange([run(Date.UTC(2027, 1, 3))], now)).toEqual({ first: now, last: month(2027, 2) });
});

describe('totals', () => {
  const december = month(2026, 12);
  const at = Date.UTC(2026, 11, 5);
  it('adds up only the runs of that month, and weighs the pace by distance', () => {
    // 10 km in 50 minutes and 2 km in 14 minutes: 64 minutes for 12 km. The average of 5:00 and 7:00 would be 6:00.
    const runs = [run(at, { distanceM: 10_000, movingS: 3000 }), run(at + 1, { distanceM: 2000, movingS: 840 }), run(Date.UTC(2026, 10, 30))];
    expect(monthTotals(runs, december)).toEqual({ runs: runs.slice(0, 2), distanceM: 12_000, movingS: 3840, paceSPerKm: 320 });
  });
  it('counts the moving time, not the total time', () => {
    expect(monthTotals([run(at, { elapsedMs: 9_000_000 })], december)).toMatchObject({ movingS: 1800, paceSPerKm: 360 });
  });
  it('counts the time of a run without distance, but not in the pace', () => {
    expect(monthTotals([run(at), run(at + 1, { distanceM: 0, movingS: 600 })], december)).toMatchObject({ movingS: 2400, paceSPerKm: 360 });
  });
  it('counts only the distance of a run without a known moving time', () => {
    const unknown = run(at + 1, { distanceM: 3000, movingS: null });
    expect(monthTotals([run(at), unknown], december)).toMatchObject({ distanceM: 8000, movingS: 1800, paceSPerKm: 360 });
    expect(monthTotals([unknown], december)).toMatchObject({ distanceM: 3000, movingS: null, paceSPerKm: null });
  });
  it('has no pace without distance', () => {
    expect(monthTotals([run(at, { distanceM: 0 })], december).paceSPerKm).toBeNull();
    expect(monthTotals([], december)).toEqual({ runs: [], distanceM: 0, movingS: 0, paceSPerKm: null });
  });
});
