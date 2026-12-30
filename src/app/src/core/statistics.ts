import { paceSPerKm } from './analysis/analyze';
import { ACTIVITY_TYPES, rulesOf, type ActivityType } from './activityType';
import { hasLabel, labelKey } from './labels';
import type { RunSummary } from './types';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/** How the runner divides the activities. */
/** In the order of the switch. The first is the default. */
export const UNITS = ['week', 'month'] as const;
export type Unit = (typeof UNITS)[number];

/** A month or a week, as a number that is one more for the next. Months count from the year 0, and weeks from the one with 1 January 1970. */
export type Period = number;

/** 1 January 1970 was a Thursday, and weeks start on Monday. */
const THURSDAY = 3;

/** The month or week in which something started, on the clock of the place where it was. */
export function periodOf(unit: Unit, at: number, utcOffsetMin: number): Period {
  const local = at + utcOffsetMin * MINUTE;
  if (unit === 'week') return Math.floor((Math.floor(local / DAY) + THURSDAY) / 7);
  const date = new Date(local);
  return date.getUTCFullYear() * 12 + date.getUTCMonth();
}

/** The first day of a month or week, at midnight in UTC. */
export const startOf = (unit: Unit, period: Period): number =>
  unit === 'week' ? (period * 7 - THURSDAY) * DAY : Date.UTC(Math.floor(period / 12), period % 12, 1);

/** The number and the first and last day of a week. The Thursday decides in which year it is, as in ISO 8601. */
export function weekOf(week: Period): { number: number; year: number; monday: number; sunday: number } {
  const monday = startOf('week', week);
  const thursday = monday + THURSDAY * DAY;
  const year = new Date(thursday).getUTCFullYear();
  return { number: 1 + Math.floor((thursday - Date.UTC(year, 0, 1)) / (7 * DAY)), year, monday, sunday: monday + 6 * DAY };
}

/** The filter on time, in the order of the screen. Each one goes up to now. */
export const SPANS = ['year', 'months12', 'years5', 'all'] as const;
export type Span = (typeof SPANS)[number];

/** Null for everything. `now` is the current month. */
export function firstMonth(span: Span, now: Period): Period | null {
  switch (span) {
    case 'year': return now - (now % 12);
    case 'months12': return now - 11;
    case 'years5': return now - 59;
    case 'all': return null;
  }
}

/** `from` is the first month, or null for everything. */
export const runsSince = (runs: readonly RunSummary[], from: Period | null): RunSummary[] =>
  runs.filter(({ startedAt, utcOffsetMin }) => from === null || periodOf('month', startedAt, utcOffsetMin) >= from);

export type Totals = {
  count: number;
  distanceM: number;
  /** Null when it is not known for any of the runs. */
  movingS: number | null;
  paceSPerKm: number | null;
};

export function totalsOf(runs: readonly RunSummary[]): Totals {
  const distance = (of: readonly RunSummary[]) => of.reduce((total, run) => total + run.distanceM, 0);
  const moving = (of: readonly RunSummary[]) => of.reduce((total, run) => total + (run.movingS ?? 0), 0);
  const known = runs.filter((run) => run.movingS !== null);
  // A run without distance would make the pace look slower than it was.
  const withDistance = known.filter((run) => run.distanceM > 0);
  return {
    count: runs.length,
    distanceM: distance(runs),
    movingS: known.length === 0 ? null : moving(known),
    paceSPerKm: paceSPerKm(moving(withDistance), distance(withDistance)),
  };
}

export type Group = { period: Period; runs: RunSummary[]; totals: Totals };

/** Only the months or weeks with runs, and the newest first. The runs keep their order. */
export function groupRuns(runs: readonly RunSummary[], unit: Unit): Group[] {
  const groups = new Map<Period, RunSummary[]>();
  for (const run of runs) {
    const period = periodOf(unit, run.startedAt, run.utcOffsetMin);
    const group = groups.get(period);
    if (group) group.push(run);
    else groups.set(period, [run]);
  }
  return [...groups].sort(([a], [b]) => b - a).map(([period, of]) => ({ period, runs: of, totals: totalsOf(of) }));
}

/** `movingS` is null when it is not known for any of the runs. */
export type ChartPoint = { period: Period; distanceM: number; movingS: number | null };

/** Every month or week up to now, also the empty ones. `from` is the first month, or null to start at the first run. */
export function chartPoints(groups: readonly Group[], unit: Unit, from: Period | null, now: Period): ChartPoint[] {
  const byPeriod = new Map(groups.map((group) => [group.period, group.totals]));
  const periods = groups.map(({ period }) => period);
  const first = from === null ? periods.reduce((a, b) => Math.min(a, b), now) : periodOf(unit, startOf('month', from), 0);
  // A run later than now means that the clock was changed.
  const last = periods.reduce((a, b) => Math.max(a, b), now);
  return Array.from({ length: last - first + 1 }, (_, i) => {
    const totals = byPeriod.get(first + i);
    return { period: first + i, distanceM: totals?.distanceM ?? 0, movingS: totals ? totals.movingS : 0 };
  });
}

/** In the order of the screens. */
export const typesOf = (runs: readonly RunSummary[]): ActivityType[] => ACTIVITY_TYPES.filter((type) => runs.some((run) => run.type === type));

/** A type with the unit of pace or speed for all of these. Different units become the speed of a ride. */
export function rateType(types: readonly ActivityType[]): ActivityType {
  const [first = 'cycling', ...others] = types;
  const { usesSpeed, paceM } = rulesOf(first);
  return others.every((type) => rulesOf(type).usesSpeed === usesSpeed && rulesOf(type).paceM === paceM) ? first : 'cycling';
}

const STEPS = [1, 1.5, 2, 2.5, 3, 4, 5, 7.5];

/** The smallest neat step with which this many steps reach the highest value. */
export function axisStep(max: number, count: number): number {
  if (max <= 0) return 1;
  const size = 10 ** Math.floor(Math.log10(max / count));
  return ([...STEPS, 10].find((step) => step * size * count >= max * (1 - 1e-9)) ?? 10) * size;
}

const byDistance = <T extends { distanceM: number }>(all: T[]): T[] => all.sort((a, b) => b.distanceM - a.distanceM);

/** The types that occur, the longest distance first. */
export const typeTotals = (runs: readonly RunSummary[]): { type: ActivityType; distanceM: number; count: number }[] =>
  byDistance(typesOf(runs).map((type) => {
    const { distanceM, count } = totalsOf(runs.filter((run) => run.type === type));
    return { type, distanceM, count };
  }));

export type LabelTotals = { label: string; distanceM: number; count: number };

/** The labels that occur, the longest distance first. An activity counts for each of its labels. */
export function labelTotals(runs: readonly RunSummary[]): LabelTotals[] {
  const totals = new Map<string, LabelTotals>();
  for (const run of runs) {
    for (const label of run.labels) {
      const key = labelKey(label);
      const of = totals.get(key) ?? { label, distanceM: 0, count: 0 };
      totals.set(key, { label: of.label, distanceM: of.distanceM + run.distanceM, count: of.count + 1 });
    }
  }
  return byDistance([...totals.values()]);
}

/** What a page is about. Gear by its id. */
export type Subject = { of: 'type'; type: ActivityType } | { of: 'gear'; id: string } | { of: 'label'; label: string };

export function runsOf(runs: readonly RunSummary[], subject: Subject): RunSummary[] {
  switch (subject.of) {
    case 'type': return runs.filter((run) => run.type === subject.type);
    case 'gear': return runs.filter((run) => run.gear?.id === subject.id);
    case 'label': return runs.filter((run) => hasLabel(run.labels, subject.label));
  }
}
