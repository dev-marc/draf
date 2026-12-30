import { FIRST_TYPE, rulesOf, type Rules } from '../activityType';
import { filterElevation } from './elevation';
import { haversineM } from './geo';
import { withoutOutliers, type TimedPoint } from './outliers';
import { findStandstill } from './standstill';

const PACE_HALF_WINDOW_S = 15;

// Far beyond any real run. They bound the work and output a crafted file can cause.
const MAX_ELAPSED_S = 30 * 24 * 3600;
const MAX_DISTANCE_M = 2_000_000;

/** `t` in milliseconds; null when the file has no time for the point. */
export type RawPoint = Omit<TimedPoint, 't'> & { t: number | null };

/** The last split may be shorter than the others. `durationS` is moving time. */
export type Split = {
  /** Counts from 1. */
  index: number;
  distanceM: number;
  durationS: number;
  elevationGainM: number | null;
};

export type TrackPoint = {
  /** Seconds since the start. */
  t: number;
  distanceM: number;
  lat: number;
  lon: number;
  ele: number | null;
  paceSPerKm: number | null;
  /** Points of different segments must never be connected. */
  segment: number;
};

export type Analysis = {
  /** Time in milliseconds of the first point that counts. */
  startedAt: number;
  distanceM: number;
  /** From the first to the last point, including pauses. */
  elapsedS: number;
  movingS: number;
  movingPaceSPerKm: number | null;
  elapsedPaceSPerKm: number | null;
  elevationGainM: number | null;
  elevationLossM: number | null;
  pointCount: number;
  splits: Split[];
  points: TrackPoint[];
};

/** Of an activity without GPS points, which can still be shared with one of its images. */
export const NO_POINTS: Analysis = {
  startedAt: 0, distanceM: 0, elapsedS: 0, movingS: 0, movingPaceSPerKm: null, elapsedPaceSPerKm: null, elevationGainM: null, elevationLossM: null,
  pointCount: 0, splits: [], points: [],
};

/** `implausible`: longer or further than any real run. */
export type AnalysisErrorCode = 'no_points' | 'no_timestamps' | 'implausible';

export class AnalysisError extends Error {
  constructor(readonly code: AnalysisErrorCode) {
    super(code);
  }
}

/** One decimal, halves up. Never used for negative values. */
const round = (value: number): number => Math.round(value * 10) / 10;

export const paceSPerKm = (seconds: number, metres: number): number | null =>
  metres >= 1 && seconds > 0 ? round((seconds / metres) * 1000) : null;

const hasTime = (point: RawPoint): point is TimedPoint => point.t !== null;

/** Times must increase strictly across the whole run; duplicates and jumps back are dropped. */
function inOrder(segments: TimedPoint[][]): TimedPoint[][] {
  const startOf = (segment: TimedPoint[]) => segment.reduce((min, p) => Math.min(min, p.t), Infinity);
  let last = -Infinity;
  return segments
    .map((points) => ({ points, start: startOf(points) }))
    .sort((a, b) => a.start - b.start)
    .map(({ points }) =>
      points.filter((p) => {
        if (p.t <= last) return false;
        last = p.t;
        return true;
      }),
    );
}

function createSplits(hasElevation: boolean, splitM: number) {
  const splits: Split[] = [];
  let distanceM = 0;
  let durationS = 0;
  let gainM = 0;

  function close(): void {
    splits.push({
      index: splits.length + 1,
      distanceM: round(distanceM),
      durationS: round(durationS),
      elevationGainM: hasElevation ? round(gainM) : null,
    });
    distanceM = durationS = gainM = 0;
  }

  return {
    add(step: number, seconds: number, rise: number): void {
      // Divide an interval that crosses the end of a split proportionally.
      while (distanceM + step >= splitM) {
        const fraction = (splitM - distanceM) / step;
        distanceM = splitM;
        durationS += seconds * fraction;
        gainM += rise * fraction;
        close();
        step *= 1 - fraction;
        seconds *= 1 - fraction;
        rise *= 1 - fraction;
      }
      distanceM += step;
      durationS += seconds;
      gainM += rise;
    },
    build(): Split[] {
      if (distanceM >= 1) close();
      return splits;
    },
  };
}

/** Pace per point over the half minute around it; null while standing still. */
function paces(t: number[], distances: number[], minSpeedMps: number): (number | null)[] {
  let lo = 0;
  let hi = 0;
  return t.map((now, i) => {
    while (lo < i - 1 && now - t[lo]! > PACE_HALF_WINDOW_S) lo++;
    hi = Math.max(hi, Math.min(i + 1, t.length - 1));
    while (hi + 1 < t.length && t[hi + 1]! - now <= PACE_HALF_WINDOW_S) hi++;
    const span = t[hi]! - t[lo]!;
    const covered = distances[hi]! - distances[lo]!;
    return span > 0 && covered / span >= minSpeedMps ? round((span / covered) * 1000) : null;
  });
}

/** What the type of activity decides. A higher speed than the limit is an error of GPS. */
export type AnalysisRules = Pick<Rules, 'maxSpeedMps' | 'minSpeedMps' | 'splitM'>;

/** Calculates everything Draf shows about an activity. Throws an AnalysisError. */
export function analyze(input: RawPoint[][], rules: AnalysisRules = rulesOf(FIRST_TYPE)): Analysis {
  const { maxSpeedMps, minSpeedMps, splitM } = rules;
  const timed = input.map((segment) => segment.filter(hasTime)).filter((segment) => segment.length > 0);
  if (timed.length === 0) {
    throw new AnalysisError(input.some((segment) => segment.length > 0) ? 'no_timestamps' : 'no_points');
  }
  const segments = inOrder(timed).flatMap((segment) => withoutOutliers(segment, maxSpeedMps));

  const startedAt = segments[0]![0]!.t;
  const elapsedS = (segments.at(-1)!.at(-1)!.t - startedAt) / 1000;
  if (elapsedS > MAX_ELAPSED_S) throw new AnalysisError('implausible');

  const hasElevation = segments.some((segment) => segment.filter((p) => p.ele !== null).length > 1);
  const splits = createSplits(hasElevation, splitM);
  const points: TrackPoint[] = [];
  let distanceM = 0;
  let movingS = 0;
  let gainM = 0;
  let lossM = 0;

  segments.forEach((raw, segment) => {
    const t = raw.map((p) => (p.t - startedAt) / 1000);
    const ele = filterElevation(t, raw.map((p) => p.ele));
    let previousEle = ele.find((e) => e !== null) ?? 0;
    const still = findStandstill(raw, t, minSpeedMps);
    if (!still) throw new AnalysisError('implausible');

    const distances = [distanceM];
    for (let i = 1; i < raw.length; i++) {
      const step = haversineM(raw[i - 1]!, raw[i]!);
      const seconds = t[i]! - t[i - 1]!;

      const change = (ele[i] ?? previousEle) - previousEle;
      previousEle += change;
      const rise = Math.max(change, 0);
      gainM += rise;
      lossM += Math.max(-change, 0);

      if (!still[i] && step / seconds >= minSpeedMps) {
        // Checked before splitting: this caps the number of splits.
        if (distanceM + step > MAX_DISTANCE_M) throw new AnalysisError('implausible');
        distanceM += step;
        movingS += seconds;
        splits.add(step, seconds, rise);
      } else {
        splits.add(0, 0, rise);
      }
      distances.push(distanceM);
    }

    const pace = paces(t, distances, minSpeedMps);
    raw.forEach(({ lat, lon, ele }, i) => {
      points.push({ t: round(t[i]!), distanceM: round(distances[i]!), lat, lon, ele, paceSPerKm: pace[i]!, segment });
    });
  });

  return {
    startedAt: Math.floor(startedAt),
    distanceM: round(distanceM),
    elapsedS: round(elapsedS),
    movingS: round(movingS),
    movingPaceSPerKm: paceSPerKm(movingS, distanceM),
    elapsedPaceSPerKm: paceSPerKm(elapsedS, distanceM),
    elevationGainM: hasElevation ? round(gainM) : null,
    elevationLossM: hasElevation ? round(lossM) : null,
    pointCount: points.length,
    splits: splits.build(),
    points,
  };
}
