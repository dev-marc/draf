import type { ActivityType } from './activityType';
import type { Gear } from './gear';

export type Fix = {
  t: number;
  lat: number;
  lon: number;
  alt: number | null;
  mslAlt: number | null;
  acc: number | null;
};

export type RunStatus = 'recording' | 'paused' | 'finished';

export type Segment = { seq: number; startedAt: number; endedAt: number | null };

export type RunSummary = {
  id: string;
  status: RunStatus;
  type: ActivityType;
  startedAt: number;
  endedAt: number | null;
  /** Minutes east of UTC at the start: 60 in the Dutch winter. */
  utcOffsetMin: number;
  timeZone: string;
  elapsedMs: number;
  distanceM: number;
  /** Without pauses and standing still. Null until the run is analysed, and when that is not possible. */
  movingS: number | null;
  /** Number of exportable points. */
  pointCount: number;
  /** Only a name that the runner chose. Null for the one from Draf; see nameOf. */
  name: string | null;
  /** Written by the runner. Null without one. */
  description: string | null;
  /** At most three, in the order of the screen; see labels.ts. */
  labels: string[];
  /** What the runner used. Null without it. */
  gear: Gear | null;
};

/** What the runner can change. A null name is the one from Draf. */
export type RunEdit = Pick<RunSummary, 'type' | 'name' | 'description' | 'labels' | 'gear'>;

export type NewRun = Pick<RunSummary, 'id' | 'type' | 'startedAt' | 'utcOffsetMin' | 'timeZone' | 'gear'>;

export type RunData = { run: RunSummary; segments: Array<Segment & { fixes: Fix[] }> };
