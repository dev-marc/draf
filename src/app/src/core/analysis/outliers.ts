import { haversineM, type Place } from './geo';

/** A point with a time in milliseconds. */
export type TimedPoint = Place & { t: number; ele: number | null };

/** Number of mutually consistent points after which a jump is believed. */
const RELOCATION_POINTS = 5;

const isPlausible = (from: TimedPoint, to: TimedPoint, maxSpeedMps: number): boolean =>
  haversineM(from, to) <= (maxSpeedMps * (to.t - from.t)) / 1000;

/**
 * Drops points that would require an impossible speed. Input is one segment with strictly increasing
 * times. A lasting jump starts a new segment, so that it is never counted as distance.
 */
export function withoutOutliers(segment: TimedPoint[], maxSpeedMps: number): TimedPoint[][] {
  const result: TimedPoint[][] = [];
  let chain: TimedPoint[] = [];
  let pending: TimedPoint[] = [];

  for (const point of segment) {
    const previous = chain.at(-1);
    if (!previous || isPlausible(previous, point, maxSpeedMps)) {
      chain.push(point);
      pending = [];
      continue;
    }
    const last = pending.at(-1);
    if (last && !isPlausible(last, point, maxSpeedMps)) pending = [];
    pending.push(point);
    if (pending.length < RELOCATION_POINTS) continue;

    // A chain shorter than the threshold was itself the outlier (typically a bad first fix).
    if (chain.length >= RELOCATION_POINTS) result.push(chain);
    chain = pending;
    pending = [];
  }

  if (chain.length > 0) result.push(chain);
  return result;
}
