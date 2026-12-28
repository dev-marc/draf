import { paceSPerKm } from './analysis/analyze';
import { ACTIVITY_TYPES, type ActivityType } from './activityType';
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

export type TypeTotals = {
  type: ActivityType;
  count: number;
  distanceM: number;
  /** Null when it is not known for any of the runs. */
  movingS: number | null;
  paceSPerKm: number | null;
};

function totalsOf(type: ActivityType, runs: RunSummary[]): TypeTotals {
  const distance = (of: RunSummary[]) => of.reduce((total, run) => total + run.distanceM, 0);
  const moving = (of: RunSummary[]) => of.reduce((total, run) => total + (run.movingS ?? 0), 0);
  const known = runs.filter((run) => run.movingS !== null);
  // A run without distance would make the pace look slower than it was.
  const withDistance = known.filter((run) => run.distanceM > 0);
  return {
    type,
    count: runs.length,
    distanceM: distance(runs),
    movingS: known.length === 0 ? null : moving(known),
    paceSPerKm: paceSPerKm(moving(withDistance), distance(withDistance)),
  };
}

/** `types` only has those with an activity in this month, with the longest distance first. */
export type MonthTotals = { runs: RunSummary[]; types: TypeTotals[] };

export function monthTotals(all: RunSummary[], month: Month): MonthTotals {
  const runs = all.filter((run) => monthOf(run.startedAt, run.utcOffsetMin) === month);
  const types = ACTIVITY_TYPES.map((type) => totalsOf(type, runs.filter((run) => run.type === type)))
    .filter(({ count }) => count > 0)
    .sort((a, b) => b.distanceM - a.distanceM);
  return { runs, types };
}
