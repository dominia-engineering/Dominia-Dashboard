import type { Role } from '../shared/roles';

export interface SignIn {
  readonly at: number;
  readonly method: 'Authenticator code' | 'Recovery code';
}

export interface Person {
  id: string;
  name: string;
  email: string;
  role: Role;
  state: 'active' | 'invited' | 'removed';
  passwordHash: string | null;
  authenticatorLinked: boolean;
  recoveryCodes: string[];
  signIns: SignIn[];
}

/** A 24-hour link to set a password and link an authenticator app: to join, or after a reset. */
export interface Invite {
  kind: 'join' | 'reset';
  token: string;
  personId: string;
  expiresAt: number;
  used: boolean;
  /** The approved request it belongs to. */
  requestId: string | null;
  emailSent: boolean;
}

export type SessionEnd = 'idle' | 'time-limit' | 'removed' | 'sign-in-reset' | 'signed-out';

export interface Session {
  id: string;
  personId: string;
  startedAt: number;
  lastActiveAt: number;
  lastCodeAt: number;
  ended: SessionEnd | null;
}

/** Between a correct password and a correct code. */
export interface PendingSignIn {
  id: string;
  personId: string;
  step: 'code' | 'link';
  inviteToken: string | null;
  /** Chosen on an invite or reset link. Saved only when the authenticator app is linked. */
  newPasswordHash: string | null;
  /** How this person proved who they are, for their sign-in history. */
  method: SignIn['method'];
  linkedAt: number | null;
  createdAt: number;
}

export interface Tries {
  count: number;
  pausedUntil: number | null;
}

export type TeamAction = 'invite' | 'change-role' | 'reset-sign-in' | 'remove-access';

export type RequestStatus = 'waiting' | 'approved' | 'declined' | 'withdrawn' | 'cancelled';

export interface TeamRequest {
  readonly id: string;
  readonly area: 'Team';
  readonly action: TeamAction;
  readonly title: string;
  /** Null for an invite: the person does not exist until it is approved. */
  readonly personId: string | null;
  readonly personName: string;
  readonly email: string;
  /** The role asked for (invite, change role) or the current one. */
  role: Role;
  /** Kept true while a removal waits: another request may change the role first. */
  oldValue: string;
  readonly newValue: string;
  /** False while the person has only been invited. */
  readonly hasJoined: boolean;
  /** The approved role change that this request takes back. */
  readonly undoes: string | null;
  readonly reason: string;
  readonly askedById: string;
  readonly askedBy: string;
  readonly askedByRole: Role;
  readonly askedAt: number;
  status: RequestStatus;
  decidedBy: string | null;
  decidedAt: number | null;
}

/** A request about a setting or the name of a territory. It has no person. */
export interface OtherRequest {
  readonly id: string;
  readonly area: 'App config' | 'Territory names';
  readonly action: 'change-setting' | 'rename-territory';
  readonly title: string;
  /** The name of the setting or territory. */
  readonly subject: string;
  /** The key of the setting, or the id of the territory. */
  readonly key: string;
  /** The version of the setting that was seen when asking: 0 when nothing was saved. */
  readonly seenVersion: number;
  readonly oldValue: string;
  readonly newValue: string;
  readonly undoes: string | null;
  readonly reason: string;
  readonly askedById: string;
  readonly askedBy: string;
  readonly askedByRole: Role;
  readonly askedAt: number;
  status: RequestStatus;
  decidedBy: string | null;
  decidedAt: number | null;
}

export interface Territory {
  readonly id: string;
  name: string;
  readonly city: string;
  readonly district: string | null;
  /** The approved request that gave it its name. */
  renamedBy: string | null;
}

/** One change of a setting. Values are text for people, as in the real answers. */
export interface SettingVersion {
  readonly key: string;
  readonly version: number;
  readonly oldValue: string;
  readonly newValue: string;
  readonly reason: string;
  readonly changedBy: string;
  readonly changedAt: number;
  readonly undoesVersion: number | null;
  readonly requestId: string;
}

export interface AuditEntry {
  readonly id: string;
  readonly at: number;
  readonly who: string;
  readonly what: string;
  readonly oldValue: string;
  readonly newValue: string;
  readonly reason: string;
  /** Null for an entry about signing in. */
  readonly requestId: string | null;
}

export interface SampleData {
  version: number;
  /** Goes up with every change that a screen may need to show. */
  revision: number;
  people: Person[];
  invites: Invite[];
  sessions: Session[];
  pending: PendingSignIn[];
  tries: Record<string, Tries>;
  requests: TeamRequest[];
  /** Apart from Team requests, because they follow other rules. */
  otherRequests: OtherRequest[];
  settingVersions: SettingVersion[];
  territories: Territory[];
  /** When each person asked for something outside Team, in the last minute. */
  asks: Record<string, number[]>;
  /** The values in the server setting FLAG_OVERRIDES, by key. Null when it is not set. */
  overrides: Record<string, string> | null;
  audit: AuditEntry[];
  accessCheckDueAt: number;
}
