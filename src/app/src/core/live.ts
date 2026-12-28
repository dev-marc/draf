import { rulesOf, type ActivityType } from './activityType';
import { haversineM, type Place } from './analysis/geo';
import type { Fix } from './types';

/** Of the current pace. */
const WINDOW_MS = 15_000;
/** Over a shorter time, one inaccurate position would decide the pace. */
const MIN_WINDOW_MS = 5_000;
/** Between two positions this far apart, the direction says more than the error of GPS. */
const DIRECTION_M = 8;
/** The points in one part of the track. */
const PART = 100;

/** `distanceM` is without the minimum step, so that a slow pace does not go up and down. */
type Moment = Place & { t: number; distanceM: number };

/** What the recording screen shows besides the totals. */
export type Live = {
  /**
   * The lines on the map. Only the last part still changes, so that a long route is not drawn again every second. The next
   * part starts where the last one ended, except after a pause or a jump.
   */
  track: Place[][];
  /** The next point starts a new line. */
  isInterrupted: boolean;
  position: Place | null;
  /** In degrees, clockwise from north. Null until someone moved. Stays the same when standing still. */
  heading: number | null;
  /** Current pace. Null when standing still, and as long as there is not enough to calculate it. */
  paceSPerKm: number | null;
  /** The accurate positions of the last seconds. */
  recent: Moment[];
};

export const begin = (): Live => ({ track: [], isInterrupted: true, position: null, heading: null, paceSPerKm: null, recent: [] });

/** At a pause or a jump. The position and direction stay on the map. */
export const interrupt = (live: Live): Live => ({ ...live, isInterrupted: true, paceSPerKm: null, recent: [] });

const placeOf = ({ lat, lon }: Place): Place => ({ lat, lon });

function bearing(from: Place, to: Place): number {
  const rad = Math.PI / 180;
  const [a, b, d] = [from.lat * rad, to.lat * rad, (to.lon - from.lon) * rad];
  const degrees = Math.atan2(Math.sin(d) * Math.cos(b), Math.cos(a) * Math.sin(b) - Math.sin(a) * Math.cos(b) * Math.cos(d)) / rad;
  return (degrees + 360) % 360;
}

function extend(track: Place[][], point: Place): Place[][] {
  const last = track.at(-1);
  if (!last) return [[point]];
  if (last.length >= PART) return [...track, [last.at(-1)!, point]];
  return [...track.slice(0, -1), [...last, point]];
}

/** Adds a fix that fits the one before. `counted` means that the distance went up, and `from` is where that step began. */
export function follow(live: Live, type: ActivityType, from: Fix, fix: Fix, counted: boolean, distanceM: number): Live {
  const track = live.isInterrupted ? [...live.track, [placeOf(from)]] : live.track;
  const now: Moment = { ...placeOf(fix), t: fix.t, distanceM: distanceM + (counted ? 0 : haversineM(from, fix)) };
  const recent = [...live.recent.filter(({ t }) => t >= fix.t - WINDOW_MS), now];
  const first = recent[0]!;
  const speed = fix.t - first.t >= MIN_WINDOW_MS ? ((now.distanceM - first.distanceM) * 1000) / (fix.t - first.t) : 0;
  const moves = speed >= rulesOf(type).minSpeedMps;
  const before = moves ? recent.findLast((moment) => haversineM(moment, now) >= DIRECTION_M) : undefined;
  return {
    track: counted ? extend(track, placeOf(fix)) : track,
    isInterrupted: false,
    position: placeOf(fix),
    heading: before ? bearing(before, now) : live.heading,
    paceSPerKm: moves ? 1000 / speed : null,
    recent,
  };
}
