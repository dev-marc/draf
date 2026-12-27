export type CloudErrorCode =
  /** No answer. */
  | 'offline'
  /** The server does not know this backup. It never existed, or was not used for a year. */
  | 'missing'
  /** Turned off, or replaced by a new password, on a phone. */
  | 'closed'
  /** This run can never be uploaded. */
  | 'tooLarge'
  | 'full'
  /** A limit was reached, or the server does not accept anything now. */
  | 'refused'
  /** The phone cannot read the password any more. */
  | 'locked';

export class CloudError extends Error {
  constructor(readonly code: CloudErrorCode) {
    super(code);
  }
}

/** `error` is what the API itself says. Another server or a wrong address can give any status, so that counts as refused. */
export function cloudErrorOf(status: number, error: unknown): CloudError {
  if (status === 404 && error === 'not_found') return new CloudError('missing');
  if (status === 410 && error === 'closed') return new CloudError('closed');
  if (status === 413 && error === 'full') return new CloudError('full');
  if (status === 413 && error === 'too_large') return new CloudError('tooLarge');
  return new CloudError('refused');
}
