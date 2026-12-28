/** Every time and count limit in the dashboard, in one place. */
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

export const LIMITS = {
  /** An invite can be used for this long after it is approved. */
  inviteLifetimeMs: 24 * HOUR,
  /** Signed out after this long without activity. */
  idleMs: 30 * MINUTE,
  /** Signed out this long after sign-in, active or not. */
  sessionMs: 12 * HOUR,
  /** The warning appears this long before an idle sign-out. */
  idleWarningMs: 2 * MINUTE,
  /** Sending or approving a Team request needs a code no older than this. */
  freshCodeMs: 10 * MINUTE,
  /** Working assumption: the design plan gives no numbers for these two. */
  maxFailedTries: 5,
  pauseMs: 15 * MINUTE,
  /** Working assumption: the design plan gives no password rule. */
  minPasswordLength: 12,
  /** A removal or role change may not leave fewer active Owners than this. */
  minOwners: 2,
} as const;
