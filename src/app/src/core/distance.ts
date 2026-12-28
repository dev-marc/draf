import { rulesOf, type ActivityType } from './activityType';
import { haversineM } from './analysis/geo';
import type { Fix } from './types';

const MAX_ACCURACY_M = 30;
const MIN_STEP_M = 3;

/** Accuracy rule, shared by distance and export. */
export function isUsable(fix: Fix): boolean {
  return fix.acc === null || fix.acc <= MAX_ACCURACY_M;
}

/** Whether someone can have moved from one fix to the other; less than the minimum step always fits. */
export function fits(type: ActivityType, from: Fix, to: Fix): boolean {
  const step = haversineM(from, to);
  return step < MIN_STEP_M || step <= (rulesOf(type).maxSpeedMps * (to.t - from.t)) / 1000;
}

/** Distance from the last counted point, or 0 when the step does not count (yet). */
export function countedStepM(type: ActivityType, anchor: Fix, fix: Fix): number {
  const step = haversineM(anchor, fix);
  return step >= MIN_STEP_M && fits(type, anchor, fix) ? step : 0;
}
