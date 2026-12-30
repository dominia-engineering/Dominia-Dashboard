import { ApiError } from '../shared/api-error';
import type { Role } from '../shared/roles';
import { hasLiveInvite, hasLiveLink, inviteOf, leavesTooFewOwners, signInSetupOf, waitingAbout } from './requests';
import { requireRole } from './sessions';
import { respond, showEmpty } from './simulate';
import { read } from './store';
import type { Person, SampleData, SignIn } from './types';

export type StaffStatus =
  | 'Active'
  | 'Waiting for approval'
  | 'Invite sent'
  | 'Invite not sent'
  | 'Invite expired'
  | 'Reset link sent'
  | 'Reset link not sent'
  | 'Reset link expired';

export interface StaffRow {
  /** Null while an invite is still waiting for approval: there is no person to open yet. */
  id: string | null;
  name: string;
  role: Role;
  status: StaffStatus;
  isYou: boolean;
  lastSignInAt: number | null;
  /** When the current invite or reset link stops working. Null when there is none. */
  linkExpiresAt: number | null;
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
  signIns: readonly SignIn[];
  hasSignInToReset: boolean;
  resetLeavesTooFewOwners: boolean;
  /** What a reset would replace. */
  signInSetup: string;
  /** At most two: a removal may wait beside one other request. */
  waiting: WaitingRequest[];
}

export interface TeamList {
  staff: StaffRow[];
  accessCheckDueAt: number;
}

function statusOf(data: SampleData, person: Person): StaffStatus {
  if (waitingAbout(data, person.email).length > 0) return 'Waiting for approval';
  if (person.state === 'active') {
    if (person.authenticatorLinked) return 'Active';
    if (!hasLiveLink(data, person)) return 'Reset link expired';
    return inviteOf(data, person.id)?.emailSent ? 'Reset link sent' : 'Reset link not sent';
  }
  if (!hasLiveInvite(data, person)) return 'Invite expired';
  return inviteOf(data, person.id)?.emailSent ? 'Invite sent' : 'Invite not sent';
}

function toRow(data: SampleData, person: Person, you: Person): StaffRow & { id: string } {
  return {
    id: person.id,
    name: person.name,
    role: person.role,
    status: statusOf(data, person),
    isYou: person.id === you.id,
    lastSignInAt: person.signIns[0]?.at ?? null,
    linkExpiresAt: person.authenticatorLinked ? null : (inviteOf(data, person.id)?.expiresAt ?? null),
  };
}

export function listTeam(): Promise<TeamList> {
  return respond('page data', () => {
    const data = read();
    const { person: you } = requireRole(data, ['Owner']);
    if (showEmpty()) return { staff: [], accessCheckDueAt: data.accessCheckDueAt };
    const people = data.people.filter((person) => person.state !== 'removed');
    const staff: StaffRow[] = people.map((person) => toRow(data, person, you));
    for (const request of data.requests) {
      const listed = people.some((person) => person.email === request.email);
      if (request.status === 'waiting' && request.action === 'invite' && !listed) {
        staff.push({
          id: null,
          name: request.personName,
          role: request.role,
          status: 'Waiting for approval',
          isYou: false,
          lastSignInAt: null,
          linkExpiresAt: null,
        });
      }
    }
    return { staff, accessCheckDueAt: data.accessCheckDueAt };
  });
}

export function getPerson(id: string): Promise<PersonDetails> {
  return respond('page data', () => {
    const data = read();
    const { person: you } = requireRole(data, ['Owner']);
    const person = data.people.find((item) => item.id === id && item.state !== 'removed');
    if (!person) throw new ApiError('not-found', 'This person is not on the team.');
    return {
      ...toRow(data, person, you),
      email: person.email,
      signIns: showEmpty() ? [] : person.signIns,
      hasSignInToReset: person.state === 'active',
      resetLeavesTooFewOwners: leavesTooFewOwners(data, person),
      signInSetup: signInSetupOf(person),
      waiting: waitingAbout(data, person.email).map((request) => ({
        id: request.id,
        title: request.title,
        isRemoval: request.action === 'remove-access',
        askedBy: request.askedBy,
        askedAt: request.askedAt,
      })),
    };
  });
}
