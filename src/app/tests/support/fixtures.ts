import type { Fix, NewRun, RunData, RunStatus, Segment } from '../../src/core/types';

/** 2026-12-23T13:05:01Z */
export const T0 = Date.UTC(2026, 11, 23, 13, 5, 1);

export const newRun = (over: Partial<NewRun> = {}): NewRun => ({
  id: 'run-1', type: 'road', startedAt: T0, utcOffsetMin: 330, timeZone: 'Asia/Kolkata', gear: null, ...over,
});

/** From before version 1.4, for tests of the update. */
export const SHARES_TABLE = `CREATE TABLE shares(
  id TEXT PRIMARY KEY, run_id TEXT NOT NULL, status TEXT NOT NULL, secret TEXT NOT NULL,
  delete_code TEXT NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER)`;

/** Takes away what version 1.4.1 added, for tests of the update. */
export const DROP_GEAR = 'DROP INDEX runs_by_gear; ALTER TABLE runs DROP COLUMN gear_id; DROP TABLE gear; DROP TABLE restoring_gear; DROP TABLE run_images; DROP TABLE restoring_images';
export const DROP_LABELS = 'DROP TABLE labels; DROP TABLE run_labels';

const M_PER_DEG = 111195;

/** A fix `metres` north of a synthetic point in the South Atlantic, `ms` after T0. */
export const fixAt = (ms: number, metres: number, over: Partial<Fix> = {}): Fix => ({
  t: T0 + ms, lat: -45 + metres / M_PER_DEG, lon: -30, alt: 52.5, mslAlt: 7.5, acc: 5, ...over,
});

export function runData(
  status: RunStatus,
  segments: Array<Omit<Segment, 'seq'> & { fixes: Fix[] }>,
  run: Partial<NewRun> = {},
): RunData {
  return {
    run: { ...newRun(run), status, endedAt: null, elapsedMs: 0, distanceM: 0, movingS: null, pointCount: 0, name: null, description: null, labels: [] },
    segments: segments.map((s, seq) => ({ ...s, seq })),
  };
}

export function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(deepFreeze);
  }
  return value;
}
