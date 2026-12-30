import { hasCode } from '../../shared/api-error';
import { clockTime } from '../../shared/format-time';
import type { SignedOutReason } from './types';

/** The wording comes from the design plan, page 3. Keep it word for word. */
export const MESSAGES = {
  noMatch: 'That did not match. Try again.',
  paused: 'Sign-in is paused for this account.',
  inviteExpired: 'This invite has expired.',
  signedOut: 'You were signed out to keep the dashboard safe.',
  lostPhone: 'Use a recovery code.',
  removed: 'This account no longer has access.',
} as const;

export interface Message {
  text: string;
  next?: string;
}

export function messageFor(error: unknown): Message {
  if (hasCode(error, 'no-match')) return { text: MESSAGES.noMatch };
  if (hasCode(error, 'paused')) {
    return error.retryAt === undefined
      ? { text: MESSAGES.paused }
      : { text: MESSAGES.paused, next: `Try again at ${clockTime(roundUpToMinute(error.retryAt))}.` };
  }
  if (hasCode(error, 'removed')) return { text: MESSAGES.removed };
  if (hasCode(error, 'signed-out')) return { text: MESSAGES.signedOut };
  if (hasCode(error, 'invite-expired')) return { text: MESSAGES.inviteExpired, next: 'Ask an Owner for a new one.' };
  if (hasCode(error, 'reset-expired')) return { text: 'This reset link has expired.', next: 'Ask an Owner for a new one.' };
  if (hasCode(error, 'invite-used')) return { text: 'This link has already been used.', next: 'Sign in instead.' };
  // Only linking an app answers this: it worked before, but the answer with the recovery codes was lost.
  if (hasCode(error, 'conflict')) {
    return {
      text: 'Your authenticator app is already linked.',
      next: 'Sign in with your password and a code. If you did not save your recovery codes, ask an Owner for a reset.',
    };
  }
  if (hasCode(error, 'invalid')) return { text: error.message };
  if (hasCode(error, 'no-answer')) return { text: 'The dashboard did not answer.', next: 'Try again.' };
  return { text: 'The dashboard did not answer. Nothing changed.', next: 'Try again.' };
}

/** So the time shown is never earlier than the moment sign-in opens again. */
function roundUpToMinute(at: number): number {
  return Math.ceil(at / 60_000) * 60_000;
}

/** Nothing to say after someone chose to sign out, or on a first visit. */
export function signedOutMessage(reason: SignedOutReason | null): string | null {
  if (reason === null || reason === 'signed-out') return null;
  return reason === 'removed' ? MESSAGES.removed : MESSAGES.signedOut;
}
