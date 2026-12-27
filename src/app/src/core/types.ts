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
  startedAt: number;
  endedAt: number | null;
  /** Minutes east of UTC at the start: 60 in the Dutch winter. */
  utcOffsetMin: number;
  timeZone: string;
  elapsedMs: number;
  distanceM: number;
  /** Number of exportable points. */
  pointCount: number;
  /** Only a name that the runner chose. Null for the one from Draf; see nameOf. */
  name: string | null;
};

export type NewRun = Pick<RunSummary, 'id' | 'startedAt' | 'utcOffsetMin' | 'timeZone'>;

export type RunData = { run: RunSummary; segments: Array<Segment & { fixes: Fix[] }> };
