export interface Split {
  index: number;
  distanceM: number;
  durationS: number;
  elevationGainM: number | null;
}

export interface Point {
  t: string | number;
  distanceM: number;
  lat: number;
  lon: number;
  ele: number | null;
  paceSPerKm: number | null;
  segment: number;
}

export interface Analysis {
  name: string | null;
  startedAt: string;
  timeZone: string;
  distanceM: number;
  elapsedS: number;
  movingS: number;
  movingPaceSPerKm: number | null;
  elapsedPaceSPerKm: number | null;
  elevationGainM: number | null;
  elevationLossM: number | null;
  pointCount: number;
  droppedPointCount: number;
  splits: Split[];
  points: Point[];
}

export const MAX_BYTES = 20 * 1024 * 1024;

const errorCodes = ['too_large', 'unsupported_type', 'invalid_gpx', 'no_timestamps', 'no_points'] as const;
export type ErrorCode = (typeof errorCodes)[number] | 'network' | 'unknown';

export class AnalyzeError extends Error {
  constructor(public readonly code: ErrorCode) {
    super(code);
  }
}

async function errorCodeOf(response: Response): Promise<ErrorCode> {
  try {
    const body = (await response.json()) as { code?: unknown };
    const known = errorCodes.find((code) => code === body.code);
    if (known) return known;
  } catch {
    // No JSON body (proxy or host error): fall back to the status.
  }
  if (response.status === 413) return 'too_large';
  if (response.status === 415) return 'unsupported_type';
  if ([502, 503, 504].includes(response.status)) return 'network';
  return 'unknown';
}

export async function analyze(file: Blob, signal?: AbortSignal): Promise<Analysis> {
  if (file.size > MAX_BYTES) throw new AnalyzeError('too_large');
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  let response: Response;
  try {
    response = await fetch(`/api/v1/analyze?timeZone=${encodeURIComponent(timeZone)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/gpx+xml' },
      body: file,
      signal,
    });
  } catch {
    throw new AnalyzeError('network');
  }
  if (!response.ok) throw new AnalyzeError(await errorCodeOf(response));
  try {
    const result = (await response.json()) as Analysis;
    if (!Array.isArray(result.points) || !Array.isArray(result.splits)) throw new Error('shape');
    return result;
  } catch {
    throw new AnalyzeError('unknown');
  }
}
