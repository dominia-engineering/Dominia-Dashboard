import type { Role } from '../../shared/roles';

export type StaffStatus =
  | 'Active'
  | 'Waiting for approval'
  | 'Invite sent'
  | 'Invite not sent'
  | 'Invite expired'
  | 'Reset link sent'
  | 'Reset link not sent'
  | 'Reset link expired'
  /** One of the first two Owners, before they linked an authenticator app. */
  | 'Waiting for first sign-in'
  /** The same, after 24 hours: the technical team gives them a link. */
  | 'First sign-in expired';

export interface StaffRow {
  /** Null while an invite waits for approval: there is no person to open yet. */
  id: string | null;
  name: string;
  role: Role;
  status: StaffStatus;
  isYou: boolean;
  lastSignInAt: number | null;
  /** When the current invite or reset link stops working. */
  linkExpiresAt: number | null;
}

export interface Team {
  staff: StaffRow[];
  accessCheckDueAt: number;
}

export interface WaitingRequest {
  id: string;
  title: string;
  isRemoval: boolean;
  askedBy: string;
  askedAt: number;
}

export interface PersonDetails extends StaffRow {
  id: string;
  email: string;
  signIns: readonly { at: number; method: string }[];
  /** False until the person has joined. */
  hasSignInToReset: boolean;
  /** Fewer than two Owners could sign in after a reset. It is still allowed. */
  resetLeavesTooFewOwners: boolean;
  /** What a reset would replace. */
  signInSetup: string;
  waiting: WaitingRequest[];
}

export type TeamChange =
  | { action: 'invite'; name: string; email: string; role: Role; reason: string }
  | { action: 'change-role'; personId: string; role: Role; reason: string }
  | { action: 'reset-sign-in' | 'remove-access'; personId: string; reason: string };
