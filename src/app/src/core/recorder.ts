import { countedStepM, fits, isUsable } from './distance';
import { begin as beginLive, follow, interrupt, type Live } from './live';
import type { Fix, NewRun, RunData, Segment } from './types';

type ActiveState = {
  phase: 'recording' | 'paused';
  run: NewRun;
  segments: Segment[];
  distanceM: number;
  /** Last point counted for distance; null at the start of a segment. */
  anchor: Fix | null;
  lastFix: Fix | null;
  /** Number of exportable points. */
  pointCount: number;
  /** Set when an open recording was closed at launch, until the user resumes. */
  interruptedAt: number | null;
  /** Time of the fix dropped in this segment because it lay before the segment start. */
  droppedT?: number | undefined;
  /** Row of fixes that fit each other but not the anchor: may be a lasting jump. */
  jump?: { first: Fix; last: Fix; count: number } | undefined;
  /** For the screen only. Never stored: after a restart it follows from the fixes. */
  live: Live;
};

export type RecorderState = { phase: 'idle' } | ActiveState;

export type RecorderEvent =
  | { type: 'START'; run: NewRun }
  | { type: 'FIX'; fix: Fix }
  | { type: 'RECOVER'; data: RunData }
  | { type: 'PAUSE' | 'RESUME' | 'STOP'; at: number };

/** Number of fixes in a row at which a jump is believed. */
const LASTING_JUMP_FIXES = 5;

const IDLE: RecorderState = { phase: 'idle' };

function begin(run: NewRun): ActiveState {
  return {
    phase: 'recording',
    run,
    segments: [{ seq: 0, startedAt: run.startedAt, endedAt: null }],
    distanceM: 0,
    anchor: null,
    lastFix: null,
    pointCount: 0,
    interruptedAt: null,
    live: beginLive(),
  };
}

function isValid(fix: Fix): boolean {
  return (
    Number.isFinite(fix.t) &&
    Number.isFinite(fix.lat) &&
    Number.isFinite(fix.lon) &&
    Math.abs(fix.lat) <= 90 &&
    Math.abs(fix.lon) <= 180
  );
}

function addFix(s: ActiveState, fix: Fix): ActiveState {
  if (!isUsable(fix)) return { ...s, lastFix: fix };
  const { type } = s.run;
  const next = { ...s, lastFix: fix, pointCount: s.pointCount + 1 };
  let from = s.anchor ?? fix;
  if (!fits(type, from, fix)) {
    const jump =
      s.jump && fits(type, s.jump.last, fix)
        ? { ...s.jump, last: fix, count: s.jump.count + 1 }
        : { first: fix, last: fix, count: 1 };
    if (jump.count < LASTING_JUMP_FIXES) return { ...next, jump };
    // The jump itself is not counted, only the step within the row.
    from = jump.first;
  }
  const step = countedStepM(type, from, fix);
  const distanceM = s.distanceM + step;
  // A new line on the map after a pause and after a jump.
  const live = follow(from === s.anchor ? s.live : interrupt(s.live), type, from, fix, step > 0, distanceM);
  return {
    ...next,
    live,
    distanceM,
    anchor: step > 0 ? fix : from,
    jump: undefined,
  };
}

function closeSegment(segments: Segment[], at: number): Segment[] {
  return segments.map((segment) =>
    segment.endedAt === null ? { ...segment, endedAt: at } : segment,
  );
}

/** The second value keeps the duration right when the phone clock is ahead of GPS time. */
function interruptedEnd(startedAt: number, fixes: Fix[]): number {
  const first = fixes[0];
  const last = fixes.at(-1);
  return first && last ? Math.max(last.t, startedAt + (last.t - first.t)) : startedAt;
}

function recover({ run, segments }: RunData): RecorderState {
  if (run.status === 'finished') return IDLE;
  let state: ActiveState = {
    ...begin({
      id: run.id,
      type: run.type,
      startedAt: run.startedAt,
      utcOffsetMin: run.utcOffsetMin,
      timeZone: run.timeZone,
      gear: run.gear,
    }),
    phase: 'paused',
    segments: [],
  };
  for (const { fixes, ...segment } of segments) {
    state = { ...state, anchor: null, jump: undefined, live: interrupt(state.live) };
    for (const fix of fixes) state = addFix(state, fix);
    const endedAt = segment.endedAt ?? interruptedEnd(segment.startedAt, fixes);
    state = {
      ...state,
      segments: [...state.segments, { ...segment, endedAt }],
      interruptedAt: segment.endedAt === null ? endedAt : state.interruptedAt,
    };
  }
  return state;
}

/** Pure state machine. The same reference back means that the event was ignored. */
export function reduce(s: RecorderState, e: RecorderEvent): RecorderState {
  if (s.phase === 'idle') {
    if (e.type === 'START') return begin(e.run);
    if (e.type !== 'RECOVER') return s;
    const recovered = recover(e.data);
    return recovered.phase === 'idle' ? s : recovered;
  }
  if (s.phase === 'recording') {
    if (e.type === 'PAUSE') {
      return { ...s, phase: 'paused', segments: closeSegment(s.segments, e.at) };
    }
    if (e.type !== 'FIX' || !isValid(e.fix)) return s;
    const segment = s.segments.at(-1);
    const isLate = s.lastFix !== null && e.fix.t <= s.lastFix.t;
    if (isLate || !segment) return s;
    if (e.fix.t < segment.startedAt) {
      // The first one may be a cached position. A newer one is live: the phone clock is ahead.
      if (s.droppedT === undefined) return { ...s, droppedT: e.fix.t };
      if (e.fix.t <= s.droppedT) return s;
    }
    return addFix(s, e.fix);
  }
  if (e.type === 'RESUME') {
    return {
      ...s,
      phase: 'recording',
      segments: [...s.segments, { seq: s.segments.length, startedAt: e.at, endedAt: null }],
      anchor: null,
      interruptedAt: null,
      droppedT: undefined,
      jump: undefined,
      live: interrupt(s.live),
    };
  }
  return e.type === 'STOP' ? IDLE : s;
}

export function elapsedMs(s: RecorderState, now: number): number {
  if (s.phase === 'idle') return 0;
  // A negative difference means that the clock was changed.
  return s.segments.reduce(
    (sum, { startedAt, endedAt }) => sum + Math.max(0, (endedAt ?? now) - startedAt),
    0,
  );
}
