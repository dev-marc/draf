import { paceSPerKm } from './analysis/analyze';
import type { RunSummary } from './types';

/** Months since the year 0, so that the next month is one more. */
export type Month = number;

/** The month in which the run started, on the clock of the place where the run was. */
export function monthOf(at: number, utcOffsetMin: number): Month {
  const local = new Date(at + utcOffsetMin * 60_000);
  return local.getUTCFullYear() * 12 + local.getUTCMonth();
}

/** A moment in the middle of that month, in UTC. */
export const momentIn = (month: Month): number => Date.UTC(Math.floor(month / 12), month % 12, 15);

/** From the month of the first run up to the current one. A run later than that means that the clock was changed. */
export function monthRange(runs: RunSummary[], current: Month): { first: Month; last: Month } {
  let [first, last] = [current, current];
  for (const { startedAt, utcOffsetMin } of runs) {
    const month = monthOf(startedAt, utcOffsetMin);
    first = Math.min(first, month);
    last = Math.max(last, month);
  }
  return { first, last };
}

export type MonthTotals = { runs: RunSummary[]; distanceM: number; elapsedMs: number; paceSPerKm: number | null };

export function monthTotals(all: RunSummary[], month: Month): MonthTotals {
  const runs = all.filter((run) => monthOf(run.startedAt, run.utcOffsetMin) === month);
  const sum = (of: RunSummary[], value: (run: RunSummary) => number) => of.reduce((total, run) => total + value(run), 0);
  // A run without distance would make the pace look slower than it was.
  const withDistance = runs.filter((run) => run.distanceM > 0);
  const distanceM = sum(runs, (run) => run.distanceM);
  return {
    runs,
    distanceM,
    elapsedMs: sum(runs, (run) => run.elapsedMs),
    paceSPerKm: paceSPerKm(sum(withDistance, (run) => run.elapsedMs) / 1000, distanceM),
  };
}
