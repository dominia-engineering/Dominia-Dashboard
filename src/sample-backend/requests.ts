import { ApiError } from '../shared/api-error';
import { LIMITS } from '../shared/limits';
import { ROLES, type Role } from '../shared/roles';
import { addAudit } from './audit';
import { cleanEmail, findByEmail } from './credentials';
import { SIGN_IN_RESET, SIGN_IN_SET_UP } from './seed';
import { endSessions, requireFreshCode, requireRole } from './sessions';
import { emailFails, respond, showEmpty } from './simulate';
import { read, update } from './store';
import type { Invite, Person, SampleData, Session, TeamRequest } from './types';

export type NewTeamRequest =
  | { action: 'invite'; name: string; email: string; role: Role; reason: string }
  | { action: 'change-role'; personId: string; role: Role; reason: string }
  | { action: 'reset-sign-in' | 'remove-access'; personId: string; reason: string };

export interface RequestView extends TeamRequest {
  askedByYou: boolean;
  /** You would lose your access, or change role, by it. Another Owner decides. */
  aboutYou: boolean;
  /** For an approved request: whether its new value is still the value today. */
  isCurrent: boolean;
  /** Whether "Undo this change" fits, or must wait for another request about the same person. */
  undo: 'possible' | 'blocked' | null;
  /** The email with the invite or reset link. Null when there is no link that still works. */
  linkEmail: 'sent' | 'not-sent' | null;
  /** For a waiting reset: fewer than two Owners could sign in after it. */
  leavesTooFewOwners: boolean;
}

function required(value: string, what: string): string {
  const text = value.trim();
  if (!text) throw new ApiError('invalid', `${what} is missing.`);
  return text;
}

/** The invite or reset link of a person. There is never more than one. */
export function inviteOf(data: SampleData, personId: string): Invite | undefined {
  return data.invites.find((invite) => invite.personId === personId);
}

export function hasLiveLink(data: SampleData, person: Person): boolean {
  return (inviteOf(data, person.id)?.expiresAt ?? 0) > Date.now();
}

export function hasLiveInvite(data: SampleData, person: Person): boolean {
  return person.state === 'invited' && hasLiveLink(data, person);
}

export function signInSetupOf(person: Person): string {
  return person.authenticatorLinked ? SIGN_IN_SET_UP : 'Waiting for a new password and authenticator app';
}

/** Every request about one person. An invite has no person yet, so the email connects them. */
export const waitingAbout = (data: SampleData, email: string) =>
  data.requests.filter((request) => request.status === 'waiting' && request.email === email);

/**
 * With fewer than two Owners nobody could approve anything. Only Owners who can sign in count:
 * not invited ones, and not ones who still have to use a reset link.
 */
export function leavesTooFewOwners(data: SampleData, person: Person): boolean {
  if (person.role !== 'Owner' || person.state !== 'active') return false;
  const others = data.people.filter(
    (item) => item !== person && item.role === 'Owner' && item.state === 'active' && item.authenticatorLinked,
  );
  return others.length < LIMITS.minOwners;
}

function requireTwoOwnersWithout(data: SampleData, person: Person): void {
  if (leavesTooFewOwners(data, person)) {
    throw new ApiError(
      'conflict',
      `At least two active Owners must remain, because every Team change needs a second Owner. Make someone else an Owner before ${person.name} stops being one.`,
    );
  }
}

type Details = Pick<
  TeamRequest,
  'action' | 'title' | 'personId' | 'personName' | 'email' | 'role' | 'oldValue' | 'newValue' | 'hasJoined'
>;

/** Old values always come from the stored data, never from the screen. */
function describe(data: SampleData, input: NewTeamRequest): Details {
  const { action } = input;
  if ('role' in input && !ROLES.includes(input.role)) throw new ApiError('invalid', 'Unknown role.');

  if (action === 'invite') {
    const name = required(input.name, 'The name');
    const email = cleanEmail(required(input.email, 'The email'));
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ApiError('invalid', 'The email is not valid.');
    const holder = findByEmail(data, email);
    if (holder && (holder.state === 'active' || hasLiveInvite(data, holder))) {
      throw new ApiError('conflict', 'This email is already on the team.');
    }
    if (waitingAbout(data, email).length > 0) {
      throw new ApiError('conflict', 'A request for this email is already waiting.');
    }
    return {
      action,
      title: `Invite ${name} as ${input.role}`,
      personId: null,
      personName: name,
      email,
      role: input.role,
      oldValue: 'No access',
      newValue: input.role,
      hasJoined: false,
    };
  }

  const person = data.people.find((item) => item.id === input.personId && item.state !== 'removed');
  if (!person) throw new ApiError('not-found', 'This person is not on the team.');
  const waiting = waitingAbout(data, person.email);
  // A removal is urgent, so it may be sent while something else about the person waits.
  const inTheWay = action === 'remove-access' ? waiting.filter((request) => request.action === action) : waiting;
  if (inTheWay.length > 0) throw new ApiError('conflict', 'A request for this person is already waiting.');
  const subject = {
    action,
    personId: person.id,
    personName: person.name,
    email: person.email,
    hasJoined: person.state === 'active',
  };

  switch (action) {
    case 'change-role':
      if (input.role === person.role) throw new ApiError('invalid', 'Choose a different role.');
      requireTwoOwnersWithout(data, person);
      return {
        ...subject,
        title: `Change ${person.name} from ${person.role} to ${input.role}`,
        role: input.role,
        oldValue: person.role,
        newValue: input.role,
      };
    case 'reset-sign-in':
      if (person.state !== 'active') throw new ApiError('invalid', 'This person has not set up sign-in yet.');
      return {
        ...subject,
        title: `Reset two-step sign-in for ${person.name}`,
        role: person.role,
        oldValue: signInSetupOf(person),
        newValue: SIGN_IN_RESET,
      };
    case 'remove-access':
      requireTwoOwnersWithout(data, person);
      return {
        ...subject,
        title: `Remove access for ${person.name}`,
        role: person.role,
        oldValue: person.role,
        newValue: 'No access',
      };
  }
}

function addRequest(data: SampleData, asker: Person, details: Details, reason: string, undoes: string | null): TeamRequest {
  const request: TeamRequest = {
    id: crypto.randomUUID(),
    area: 'Team',
    ...details,
    undoes,
    reason: required(reason, 'The reason'),
    askedById: asker.id,
    askedBy: asker.name,
    askedByRole: asker.role,
    askedAt: Date.now(),
    status: 'waiting',
    decidedBy: null,
    decidedAt: null,
  };
  data.requests.push(request);
  return request;
}

/** Runs a change as the signed-in Owner. Only Owners ask for and decide Team requests. */
function asOwner(work: (data: SampleData, owner: Person, session: Session) => TeamRequest): Promise<RequestView> {
  return respond('team change', () =>
    update((data) => {
      const { person, session } = requireRole(data, ['Owner']);
      return toView(data, work(data, person, session), person);
    }),
  );
}

/** Asks for a Team change. Nothing about the person changes until another Owner approves. */
export function requestTeamChange(input: NewTeamRequest): Promise<RequestView> {
  return asOwner((data, asker, session) => {
    requireFreshCode(session);
    const request = addRequest(data, asker, describe(data, input), input.reason, null);
    addAudit(data, asker, 'Asked', request);
    return request;
  });
}

/** Asks to put the old role back. It is a normal request and needs a second Owner like any other. */
export function requestUndo(requestId: string, reason: string): Promise<RequestView> {
  return asOwner((data, asker, session) => {
    requireFreshCode(session);
    const original = findRequest(data, requestId);
    if (!canBeUndone(data, original) || !original.personId) {
      throw new ApiError('conflict', 'This change can no longer be undone.');
    }
    const oldRole = ROLES.find((role) => role === original.oldValue);
    if (!oldRole) throw new ApiError('invalid', 'Unknown role.');
    const details = describe(data, { action: 'change-role', personId: original.personId, role: oldRole, reason });
    const title = `Change ${original.personName} back to ${oldRole}`;
    const request = addRequest(data, asker, { ...details, title }, reason, original.id);
    addAudit(data, asker, 'Asked to undo', request, { title: original.title });
    return request;
  });
}

function findRequest(data: SampleData, requestId: string): TeamRequest {
  const request = data.requests.find((item) => item.id === requestId);
  if (!request) throw new ApiError('not-found', 'This request does not exist.');
  return request;
}

function addLink(data: SampleData, personId: string, kind: Invite['kind'], requestId: string): void {
  // A new link replaces the earlier one, which stops working.
  data.invites = data.invites.filter((invite) => invite.personId !== personId);
  data.invites.push({
    kind,
    token: crypto.randomUUID(),
    personId,
    expiresAt: Date.now() + LIMITS.inviteLifetimeMs,
    used: false,
    requestId,
    emailSent: !emailFails(),
  });
}

function apply(data: SampleData, request: TeamRequest, approver: Person): void {
  if (request.action === 'invite') {
    // An earlier invite that ran out is replaced, so its link stays dead.
    const earlier = findByEmail(data, request.email);
    if (earlier?.state === 'invited') {
      earlier.state = 'removed';
      data.invites = data.invites.filter((invite) => invite.personId !== earlier.id);
    }
    const id = crypto.randomUUID();
    // A removal that waits is about this person, so it follows them to the new invite.
    const removal = waitingAbout(data, request.email).find((item) => item.action === 'remove-access');
    if (removal) Object.assign(removal, { personId: id, role: request.role, oldValue: request.role });
    data.people.push({
      id,
      name: request.personName,
      email: request.email,
      role: request.role,
      state: 'invited',
      passwordHash: null,
      authenticatorLinked: false,
      recoveryCodes: [],
      signIns: [],
    });
    addLink(data, id, 'join', request.id);
    return;
  }

  const person = data.people.find((item) => item.id === request.personId);
  if (!person || person.state === 'removed') throw new ApiError('not-found', 'This person is not on the team.');
  switch (request.action) {
    case 'change-role': {
      requireTwoOwnersWithout(data, person);
      const wasOwner = person.role === 'Owner';
      person.role = request.role;
      const removal = waitingAbout(data, person.email).find((item) => item.action === 'remove-access');
      if (removal) Object.assign(removal, { role: person.role, oldValue: person.role });
      if (wasOwner) {
        cancel(data, (other) => other.askedById === person.id, request, approver, `${person.name} is no longer an Owner`);
      }
      return;
    }
    case 'reset-sign-in':
      person.passwordHash = null;
      person.authenticatorLinked = false;
      person.recoveryCodes = [];
      // Someone halfway through signing in must not finish with the old password.
      data.pending = data.pending.filter((pending) => pending.personId !== person.id);
      addLink(data, person.id, 'reset', request.id);
      endSessions(data, person.id, 'sign-in-reset');
      return;
    case 'remove-access':
      requireTwoOwnersWithout(data, person);
      Object.assign(person, { state: 'removed', passwordHash: null, authenticatorLinked: false, recoveryCodes: [] });
      data.invites = data.invites.filter((invite) => invite.personId !== person.id);
      endSessions(data, person.id, 'removed');
      cancel(
        data,
        (other) => other.askedById === person.id || other.email === person.email,
        request,
        approver,
        `Access for ${person.name} was removed`,
      );
      return;
  }
}

/**
 * Closes waiting requests that make no sense after the one that is being approved. Refuses the whole approval when
 * one of them is about the approver's own access, or an Owner could stop their own removal this way.
 */
function cancel(data: SampleData, fits: (request: TeamRequest) => boolean, approved: TeamRequest, approver: Person, reason: string) {
  for (const other of data.requests) {
    if (other === approved || other.status !== 'waiting' || !fits(other)) continue;
    if (isAboutOwnAccess(other, approver)) {
      throw new ApiError('not-allowed', 'Approving this would cancel a request about you, so another Owner must decide it.');
    }
    close(other, 'cancelled', approver);
    addAudit(data, approver, 'Cancelled', other, { reason });
  }
}

function close(request: TeamRequest, status: Exclude<TeamRequest['status'], 'waiting'>, person: Person): void {
  request.status = status;
  request.decidedBy = person.name;
  request.decidedAt = Date.now();
}

function findWaiting(data: SampleData, requestId: string): TeamRequest {
  const request = findRequest(data, requestId);
  if (request.status !== 'waiting') throw new ApiError('conflict', 'This request was already decided.');
  return request;
}

const isAboutOwnAccess = (request: TeamRequest, person: Person) =>
  (request.action === 'remove-access' || request.action === 'change-role') && request.personId === person.id;

function refuseOwnAccess(request: TeamRequest, person: Person): void {
  if (isAboutOwnAccess(request, person)) throw new ApiError('not-allowed', 'This is about you, so another Owner must decide it.');
}

export function approveRequest(requestId: string): Promise<RequestView> {
  return asOwner((data, person, session) => {
    const request = findWaiting(data, requestId);
    if (request.askedById === person.id) throw new ApiError('not-allowed', 'Someone else must approve this.');
    refuseOwnAccess(request, person);
    const asker = data.people.find((item) => item.id === request.askedById);
    if (asker?.state !== 'active' || asker.role !== 'Owner') {
      throw new ApiError('conflict', `${request.askedBy} asked for this but is no longer an Owner. Decline it, and ask again if it is still needed.`);
    }
    requireFreshCode(session);
    apply(data, request, person);
    close(request, 'approved', person);
    addAudit(data, person, 'Approved', request);
    return request;
  });
}

export function declineRequest(requestId: string): Promise<RequestView> {
  return asOwner((data, person) => {
    const request = findWaiting(data, requestId);
    if (request.askedById === person.id) throw new ApiError('not-allowed', 'Withdraw your own request instead.');
    refuseOwnAccess(request, person);
    close(request, 'declined', person);
    addAudit(data, person, 'Declined', request);
    return request;
  });
}

/** Takes back your own request before anyone decides it. */
export function withdrawRequest(requestId: string): Promise<RequestView> {
  return asOwner((data, person) => {
    const request = findWaiting(data, requestId);
    if (request.askedById !== person.id) throw new ApiError('not-allowed', 'Only the person who asked can withdraw this.');
    close(request, 'withdrawn', person);
    addAudit(data, person, 'Withdrew', request);
    return request;
  });
}

function isCurrent(data: SampleData, request: TeamRequest): boolean {
  if (request.status !== 'approved') return false;
  const person = findByEmail(data, request.email);
  switch (request.action) {
    case 'invite':
      return person?.state !== 'removed' && person?.role === request.role;
    case 'change-role':
      return person?.id === request.personId && person.state !== 'removed' && person.role === request.role;
    case 'reset-sign-in':
      return person?.id === request.personId && person.state === 'active' && !person.authenticatorLinked;
    case 'remove-access':
      return person?.id === request.personId && person.state === 'removed';
  }
}

const canBeUndone = (data: SampleData, request: TeamRequest) => request.action === 'change-role' && isCurrent(data, request);

function toView(data: SampleData, request: TeamRequest, you: Person): RequestView {
  let undo: RequestView['undo'] = null;
  if (canBeUndone(data, request)) undo = waitingAbout(data, request.email).length > 0 ? 'blocked' : 'possible';
  const link = liveLinkOf(data, request);
  const linkEmail = link ? (link.emailSent ? 'sent' : 'not-sent') : null;
  const target = data.people.find((item) => item.id === request.personId);
  const isWaitingReset = request.status === 'waiting' && request.action === 'reset-sign-in';
  return {
    ...request,
    askedByYou: request.askedById === you.id,
    aboutYou: isAboutOwnAccess(request, you),
    isCurrent: isCurrent(data, request),
    undo,
    linkEmail,
    leavesTooFewOwners: isWaitingReset && target !== undefined && leavesTooFewOwners(data, target),
  };
}

const liveLinkOf = (data: SampleData, request: TeamRequest): Invite | undefined =>
  data.invites.find((invite) => invite.requestId === request.id && !invite.used && invite.expiresAt > Date.now());

/** Emails a new link. The old one stops working, and the 24 hours do not start again. */
export function sendEmail(requestId: string): Promise<RequestView> {
  return asOwner((data, person, session) => {
    requireFreshCode(session);
    const request = findRequest(data, requestId);
    const link = liveLinkOf(data, request);
    if (!link) throw new ApiError('conflict', 'This link can no longer be used. Ask for a new one.');
    Object.assign(link, { token: crypto.randomUUID(), emailSent: !emailFails() });
    // Someone else may have opened the old one.
    data.pending = data.pending.filter((pending) => pending.personId !== link.personId);
    addAudit(data, person, 'Asked to send the email again', request);
    return request;
  });
}

/**
 * The requests this person's role decides. Every request is a Team request for now, and only
 * Owners decide those, so Operations gets an empty list. Waiting removals come first, then the newest.
 */
export function listRequests(): Promise<RequestView[]> {
  return respond('page data', () => {
    const data = read();
    const { person } = requireRole(data, ['Owner', 'Operations']);
    if (person.role !== 'Owner' || showEmpty()) return [];
    const removalFirst = (request: TeamRequest) =>
      request.status === 'waiting' && request.action === 'remove-access' ? 0 : 1;
    const latest = (request: TeamRequest) => request.decidedAt ?? request.askedAt;
    return data.requests
      .map((request) => toView(data, request, person))
      .sort((a, b) => removalFirst(a) - removalFirst(b) || latest(b) - latest(a));
  });
}
