import type { Fix } from './types';

const EARTH_RADIUS_M = 6_371_008.8;
const MAX_ACCURACY_M = 30;
const MIN_STEP_M = 3;
const MAX_SPEED_MPS = 10;

const rad = (degrees: number): number => (degrees * Math.PI) / 180;

export function haversineM(a: Fix, b: Fix): number {
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Accuracy rule, shared by distance and export. */
export function isUsable(fix: Fix): boolean {
  return fix.acc === null || fix.acc <= MAX_ACCURACY_M;
}

/** Whether a runner can have moved from one fix to the other; less than the minimum step always fits. */
export function fits(from: Fix, to: Fix): boolean {
  const step = haversineM(from, to);
  return step < MIN_STEP_M || step <= (MAX_SPEED_MPS * (to.t - from.t)) / 1000;
}

/** Distance from the last counted point, or 0 when the step does not count (yet). */
export function countedStepM(anchor: Fix, fix: Fix): number {
  const step = haversineM(anchor, fix);
  return step >= MIN_STEP_M && fits(anchor, fix) ? step : 0;
}
