/** Why a call failed. Screens use the code to choose what to show. */
const CODES = [
  'no-match',
  'paused',
  'removed',
  'signed-out',
  'code-needed',
  'invite-expired',
  'invite-used',
  'reset-expired',
  'not-allowed',
  'not-found',
  'invalid',
  'conflict',
  /** The backend answered that it cannot do this now. Nothing changed. */
  'unavailable',
  /** Not from the backend: its answer never came, so a change may or may not have been saved. */
  'no-answer',
] as const;

export type ApiErrorCode = (typeof CODES)[number];

export const isApiErrorCode = (value: unknown): value is ApiErrorCode => CODES.some((code) => code === value);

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

/**
 * The message for a change that failed: what failed, the backend's own reason, and whether anything
 * changed. `failed` is a sentence such as "Not approved."
 */
export function changeFailed(failed: string, error: unknown): string {
  if (hasCode(error, 'no-answer')) {
    return 'The dashboard did not answer, so this may or may not have been saved. Check before you try again.';
  }
  const why = error instanceof ApiError && error.code !== 'unavailable' ? error.message : 'The dashboard did not answer.';
  return `${failed} ${why} Nothing changed.`;
}
