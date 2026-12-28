import type { Role } from '../../shared/roles';

export type SignedOutReason = 'idle' | 'time-limit' | 'removed' | 'sign-in-reset' | 'signed-out';

export type SessionInfo =
  | { state: 'signed-in'; person: { id: string; name: string; role: Role }; idleEndsAt: number; endsAt: number }
  | { state: 'signed-out'; reason: SignedOutReason | null };

/** What comes after the password: enter a code, or link an authenticator app first. */
export interface NextStep {
  pendingId: string;
  step: 'code' | 'link';
}

/** A link to join, or to set up sign-in again after a reset. */
export interface Invite {
  kind: 'join' | 'reset';
  role: Role;
  email: string;
  expiresAt: number;
}

/** A code from the authenticator app, or a recovery code when the phone is lost. */
export interface Proof {
  kind: 'code' | 'recovery';
  value: string;
}
