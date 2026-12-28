import { haversineM } from './geo';
import type { TimedPoint } from './outliers';

const RADIUS_M = 5;
const TRIM_M = 2.5;

/** Far above what a real recording needs; bounds the time that a crafted file can cost. */
const MAX_DISTANCE_CHECKS = 50_000_000;

/**
 * Finds periods of standing still. Speed between two points is not enough for that: GPS jitter looks like
 * slow running. A period counts when the positions stay within a few metres for longer than the slowest movement needs.
 *
 * Element i is true if the interval ending at point i was spent standing still; `t` is in seconds. Returns
 * null when the points cannot come from a real run.
 */
export function findStandstill(points: TimedPoint[], t: number[], minSpeedMps: number): boolean[] | null {
  const minDurationS = RADIUS_M / minSpeedMps;
  const result = points.map(() => false);
  let checks = 0;
  for (let j = 0; j < points.length - 1; ) {
    const from = points[j]!;
    let k = j;
    while (k + 1 < points.length && haversineM(from, points[k + 1]!) <= RADIUS_M) k++;

    checks += k - j + 1;
    if (checks > MAX_DISTANCE_CHECKS) return null;

    if (t[k]! - t[j]! < minDurationS) {
      j++;
      continue;
    }

    let lat = 0;
    let lon = 0;
    for (let i = j; i <= k; i++) {
      lat += points[i]!.lat;
      lon += points[i]!.lon;
    }
    const centre = { lat: lat / (k - j + 1), lon: lon / (k - j + 1) };

    // Trim the approach and departure that happen to fall within the radius.
    let start = j;
    let end = k;
    while (start < end && haversineM(centre, points[start]!) > TRIM_M) start++;
    while (end > start && haversineM(centre, points[end]!) > TRIM_M) end--;
    for (let i = start + 1; i <= end; i++) result[i] = true;

    // Nothing marked: skip the whole cluster instead of rescanning it from every point.
    j = Math.max(end > start ? end : k, j + 1);
  }
  return result;
}
