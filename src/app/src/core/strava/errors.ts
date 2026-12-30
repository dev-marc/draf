export type StravaErrorCode =
  | 'notStrava'
  /** An export in another language than Dutch. */
  | 'language'
  | 'unreadable'
  | 'noSpace'
  | 'cancelled';

export class StravaError extends Error {
  constructor(readonly code: StravaErrorCode) {
    super(code);
  }
}
