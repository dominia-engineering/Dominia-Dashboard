import type { Role } from '../../shared/roles';

export type RequestStatus = 'waiting' | 'approved' | 'declined' | 'withdrawn' | 'cancelled';

/** `area` is the part of the dashboard it comes from. It also says which kind of request this is. */
export type ApprovalRequest = TeamRequest | OtherRequest;

export interface TeamRequest extends CommonFields {
  area: 'Team';
  action: 'invite' | 'change-role' | 'reset-sign-in' | 'remove-access';
  personName: string;
  email: string;
  role: Role;
  hasJoined: boolean;
}

/** A request about a setting or the name of a territory. */
export interface OtherRequest extends CommonFields {
  area: 'App config' | 'Territory names';
  action: 'change-setting' | 'rename-territory';
  /** The name of the setting or territory. */
  subject: string;
}

interface CommonFields {
  id: string;
  title: string;
  oldValue: string;
  newValue: string;
  reason: string;
  /** Set when this request takes back an earlier one. */
  undoes: string | null;
  askedBy: string;
  askedByRole: Role;
  askedByYou: boolean;
  /** You would lose your access, or change role, by it. Another Owner decides. */
  aboutYou: boolean;
  askedAt: number;
  status: RequestStatus;
  decidedBy: string | null;
  decidedAt: number | null;
  /** For an approved request: whether its new value is still the value today. */
  isCurrent: boolean;
  /** 'blocked' while another request about the same person, setting or territory waits. */
  undo: 'possible' | 'blocked' | null;
  /** The email with the invite or reset link. Null when there is no link that still works. */
  linkEmail: 'sent' | 'not-sent' | null;
  /** For a waiting reset: fewer than two Owners could sign in after it. It is still allowed. */
  leavesTooFewOwners: boolean;
}
