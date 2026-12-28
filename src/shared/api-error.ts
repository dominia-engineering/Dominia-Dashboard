/** Why the backend refused. Screens use the code to choose what to show. */
export type ApiErrorCode =
  | 'no-match'
  | 'paused'
  | 'removed'
  | 'signed-out'
  | 'code-needed'
  | 'invite-expired'
  | 'invite-used'
  | 'reset-expired'
  | 'not-allowed'
  | 'not-found'
  | 'invalid'
  | 'conflict'
  | 'unavailable';

export class ApiError extends Error {
  readonly code: ApiErrorCode;
  /** For 'paused': when sign-in opens again. */
  readonly retryAt: number | undefined;

  constructor(code: ApiErrorCode, message: string, retryAt?: number) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.retryAt = retryAt;
  }
}

export function hasCode(error: unknown, code: ApiErrorCode): error is ApiError {
  return error instanceof ApiError && error.code === code;
}

/** The backend's own reason, for a message such as "Your request was not sent. <reason> Nothing changed." */
export function whyItFailed(error: unknown): string {
  if (error instanceof ApiError && error.code !== 'unavailable') return error.message;
  return 'The dashboard did not answer.';
}
