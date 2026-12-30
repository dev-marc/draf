import type { Activity } from './activity';
import type { Analysis, TrackPoint } from './analysis/analyze';
import { isUsable } from './distance';
import type { ActivityStore } from './ports';
import { analyzeRun } from './runAnalysis';
import type { Fix, RunData } from './types';

/** What the buttons beside the slider move. */
export const TRIM_STEP_MS = 10_000;
/** Fewer do not make a route. */
export const MIN_KEPT_POINTS = 2;

type Span = {
  seq: number;
  startedAt: number;
  durationMs: number;
  /** Recorded time before this segment. */
  fromMs: number;
  /** From the time of GPS to the phone clock. */
  shiftMs: number;
  fixes: Fix[];
};

/** Places in a run are recorded time, without pauses: the total time that the activity would get. */
export type Timeline = { spans: Span[]; totalMs: number; /** The earliest end. The same as the total when nothing can go. */ minMs: number };

export type Cut = {
  /** The last segment that stays. */
  segment: number;
  /** By the phone clock. */
  endedAt: number;
  /** Time of GPS of the last fix that stays in that segment. Null when none does. */
  lastT: number | null;
};

/** Two clocks that are right can still differ this much. */
const CLOCK_TOLERANCE_MS = 5000;

/**
 * The phone clock and GPS can differ, by an hour for example, and nothing records by how much. A fix always arrived within its segment, so the
 * times can show that the clocks differ. The first fix then comes right after the start: GPS was already searching. The last one says less, because
 * GPS is often gone at the end. A phone clock that is behind by less than that last part without GPS is not noticed.
 */
function shiftOf(startedAt: number, endedAt: number, fixes: Fix[]): number {
  const [first, last] = [fixes[0], fixes.at(-1)];
  if (!first || !last) return 0;
  const isBehind = last.t > endedAt + CLOCK_TOLERANCE_MS;
  if (first.t < startedAt || isBehind) return startedAt - first.t;
  return Math.min(0, endedAt - last.t);
}

export function timelineOf({ segments }: Pick<RunData, 'segments'>): Timeline {
  let totalMs = 0;
  const spans = segments.map(({ seq, startedAt, endedAt, fixes }): Span => {
    const end = endedAt ?? startedAt;
    // As in elapsedMs of the recorder: a negative difference means that the clock was changed.
    const durationMs = Math.max(0, end - startedAt);
    const span = { seq, startedAt, durationMs, fromMs: totalMs, shiftMs: shiftOf(startedAt, end, fixes), fixes };
    totalMs += durationMs;
    return span;
  });
  const times = spans.flatMap((span) => span.fixes.filter(isUsable).map(({ t }) =>
    span.fromMs + Math.min(span.durationMs, Math.max(0, t + span.shiftMs - span.startedAt))));
  const first = times[MIN_KEPT_POINTS - 1] ?? totalMs;
  return { spans, totalMs, minMs: wholeSecond(Math.ceil(first / 1000) * 1000, totalMs) };
}

/** Less than a second from the end is the end: the screen would say that 0:00 is deleted. */
const wholeSecond = (ms: number, totalMs: number): number => (totalMs - ms < 1000 ? totalMs : Math.round(ms / 1000) * 1000);

/** The nearest place that can be the new end. */
export const snapEnd = ({ minMs, totalMs }: Timeline, ms: number): number => Math.max(minMs, wholeSecond(ms, totalMs));

/** What stays when the run ends at this place. A place on a pause is the end of the segment before it. */
export function cutAt({ spans }: Timeline, ms: number): Cut {
  const span = spans.find(({ fromMs, durationMs }) => ms <= fromMs + durationMs) ?? spans.at(-1)!;
  const partMs = Math.min(ms - span.fromMs, span.durationMs);
  const endedAt = span.startedAt + partMs;
  // At the end of a segment all its fixes stay, also when the clock was changed meanwhile.
  const kept = partMs === span.durationMs ? span.fixes : span.fixes.filter(({ t }) => t + span.shiftMs <= endedAt);
  return { segment: span.seq, endedAt, lastT: kept.at(-1)?.t ?? null };
}

const keptSegments = ({ segments }: RunData, { segment, endedAt, lastT }: Cut): RunData['segments'] =>
  segments.filter(({ seq }) => seq <= segment).map((of) => (of.seq < segment ? of
    : { ...of, endedAt, fixes: of.fixes.filter(({ t }) => lastT !== null && t <= lastT) }));

/** Divides the points of the whole analysis for the drawing. `gone` starts where `kept` ends, unless there is a pause between them. */
export function splitPoints({ startedAt, points }: Analysis, { spans }: Timeline, cut: Cut): { kept: TrackPoint[]; gone: TrackPoint[] } {
  const before = spans.filter(({ seq }) => seq < cut.segment).flatMap(({ fixes }) => fixes.at(-1)?.t ?? []);
  const lastT = cut.lastT ?? before.at(-1) ?? -Infinity;
  // The analysis rounds to tenths of a second.
  const after = points.findIndex(({ t }) => startedAt + t * 1000 > lastT + 50);
  if (after < 0) return { kept: points, gone: [] };
  // There is always a place for the mark of the end.
  const count = Math.max(1, after);
  const isJoined = points[count]?.segment === points[count - 1]!.segment;
  return { kept: points.slice(0, count), gone: points.slice(isJoined ? count - 1 : count) };
}

export type TrimPlan = {
  cut: Cut;
  /** Of what stays: exactly what is stored and shown afterwards. */
  analysis: Analysis;
  elapsedMs: number;
  pointCount: number;
};

/** Calculates the activity with a new end, without changing anything. Throws when that is not possible. */
export function planTrim(data: RunData, timeline: Timeline, ms: number): TrimPlan {
  const cut = cutAt(timeline, ms);
  const segments = keptSegments(data, cut);
  const pointCount = segments.reduce((sum, { fixes }) => sum + fixes.filter(isUsable).length, 0);
  const analysis = pointCount < MIN_KEPT_POINTS ? null : analyzeRun({ ...data, segments });
  if (!analysis) throw new Error('too_few_points');
  return { cut, analysis, elapsedMs: ms, pointCount };
}

/** Deletes everything after the new end, for good. Throws when it cannot be saved; nothing is changed then. */
export function trimActivity(store: Pick<ActivityStore, 'trimRun'>, activity: Activity, { cut, analysis, elapsedMs, pointCount }: TrimPlan, now: number): Activity {
  const { distanceM, movingS } = analysis;
  const figures = { elapsedMs, distanceM, movingS, pointCount };
  store.trimRun(activity.run.id, cut, figures, now);
  return { ...activity, run: { ...activity.run, ...figures, endedAt: cut.endedAt }, analysis, failed: false };
}
