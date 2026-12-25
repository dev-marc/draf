export type ErrorCode = 'too_large' | 'invalid_gpx' | 'no_timestamps' | 'no_points' | 'unknown';

export class AnalyzeError extends Error {
  constructor(readonly code: ErrorCode) {
    super(code);
  }
}
