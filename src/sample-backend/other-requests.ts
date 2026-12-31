/** Requests about settings and territory names. Owners and Operations ask, and only another Owner approves. */
import { ApiError } from '../shared/api-error';
import { roleIn, type Role } from '../shared/roles';
import { addAudit } from './audit';
import { close, required } from './request-steps';
import { requireFreshCode, requireRole } from './sessions';
import { newestVersion, SETTINGS } from './settings';
import { respond } from './simulate';
import { update } from './store';
import type { OtherRequest, Person, SampleData, Session } from './types';

export const MAY_ASK: readonly Role[] = ['Owner', 'Operations'];

const TERRITORIES: Record<string, string> = { 'territory-1': 'Old Harbour', 'territory-2': 'North Gate' };

/** `key` is that of the setting, or the id of the territory. `value` is the new value or name, as text. */
export interface NewOtherRequest {
  area: OtherRequest['area'];
  key: string;
  value: string;
  reason: string;
}

/** Like a Team request, without the fields about a person. */
export interface OtherRequestView extends Omit<OtherRequest, 'key' | 'seenVersion' | 'askedById'> {
  askedByYou: boolean;
  aboutYou: false;
  isCurrent: boolean;
  undo: 'possible' | 'blocked' | null;
  linkEmail: null;
  leavesTooFewOwners: false;
  /** Never sent. */
  personName?: undefined;
}

type Details = Pick<OtherRequest, 'area' | 'action' | 'title' | 'subject' | 'key' | 'seenVersion' | 'oldValue' | 'newValue'>;

const waitsFor = (data: SampleData, { area, key }: Pick<OtherRequest, 'area' | 'key'>) =>
  data.otherRequests.some((request) => request.status === 'waiting' && request.area === area && request.key === key);

/** The value that a change would replace. */
function currentOf(data: SampleData, key: string) {
  const setting = SETTINGS.find((item) => item.key === key);
  if (!setting) throw new ApiError('not-found', 'This setting does not exist.');
  const saved = newestVersion(data, key);
  return { name: setting.name, version: saved?.version ?? 0, value: saved?.newValue ?? setting.today };
}

function describe(data: SampleData, { area, key, value }: Omit<NewOtherRequest, 'reason'>, verb = 'to'): Details {
  if (area === 'Territory names') {
    const old = TERRITORIES[key];
    if (!old) throw new ApiError('not-found', 'This territory does not exist.');
    if (waitsFor(data, { area, key })) throw new ApiError('conflict', 'A request for this territory is already waiting.');
    const title = `Rename ${old} to ${value}`;
    return { area, action: 'rename-territory', title, subject: old, key, seenVersion: 0, oldValue: old, newValue: value };
  }
  const { name, version, value: old } = currentOf(data, key);
  if (waitsFor(data, { area, key })) throw new ApiError('conflict', 'A request for this setting is already waiting.');
  if (value === old) throw new ApiError('invalid', 'Choose a different value.');
  const title = `Change ${name} ${verb} ${value}`;
  return { area, action: 'change-setting', title, subject: name, key, seenVersion: version, oldValue: old, newValue: value };
}

function add(data: SampleData, asker: Person, details: Details, reason: string, undoes: string | null): OtherRequest {
  const request: OtherRequest = {
    id: crypto.randomUUID(),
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
  data.otherRequests.push(request);
  return request;
}

const isCurrent = (data: SampleData, { id, key }: OtherRequest) => newestVersion(data, key)?.requestId === id;

export function viewOther(data: SampleData, request: OtherRequest, you: Person): OtherRequestView {
  const { id, area, action, title, subject, oldValue, newValue, undoes, reason, askedBy, askedByRole, askedAt } = request;
  const { status, decidedBy, decidedAt } = request;
  const current = isCurrent(data, request);
  return {
    ...{ id, area, action, title, subject, oldValue, newValue, undoes, reason, askedBy, askedByRole, askedAt },
    ...{ status, decidedBy, decidedAt },
    askedByYou: request.askedById === you.id,
    aboutYou: false,
    isCurrent: current,
    // Only Owners can use the route.
    undo: current && you.role === 'Owner' ? (waitsFor(data, request) ? 'blocked' : 'possible') : null,
    linkEmail: null,
    leavesTooFewOwners: false,
  };
}

function as(allowed: readonly Role[], work: (data: SampleData, person: Person, session: Session) => OtherRequest): Promise<OtherRequestView> {
  return respond('team change', () =>
    update((data) => {
      const { person, session } = requireRole(data, allowed);
      return viewOther(data, work(data, person, session), person);
    }),
  );
}

/** Asks for a change. The real backend has no route for this yet, so http.ts has none either: only tests call it. */
export function requestOtherChange(input: NewOtherRequest): Promise<OtherRequestView> {
  return as(MAY_ASK, (data, asker, session) => {
    requireFreshCode(session);
    const request = add(data, asker, describe(data, input), input.reason, null);
    addAudit(data, asker, 'Asked', request);
    return request;
  });
}

function find(data: SampleData, id: string): OtherRequest {
  const request = data.otherRequests.find((item) => item.id === id);
  if (!request) throw new ApiError('not-found', 'This request does not exist.');
  return request;
}

function findWaiting(data: SampleData, id: string): OtherRequest {
  const request = find(data, id);
  if (request.status !== 'waiting') throw new ApiError('conflict', 'This request was already decided.');
  return request;
}

export function approveOther(id: string): Promise<OtherRequestView> {
  return as(['Owner'], (data, person, session) => {
    const request = findWaiting(data, id);
    if (request.askedById === person.id) throw new ApiError('not-allowed', 'Someone else must approve this.');
    const asker = data.people.find((item) => item.id === request.askedById);
    if (asker?.state !== 'active' || !roleIn(asker.role, MAY_ASK)) {
      throw new ApiError('conflict', `${request.askedBy} asked for this but may no longer ask for it. Decline it, and ask again if it is still needed.`);
    }
    requireFreshCode(session);
    save(data, request);
    close(request, 'approved', person);
    addAudit(data, person, 'Approved', request);
    return request;
  });
}

/** Saves the approved value as a new version. Names of territories come later. */
function save(data: SampleData, request: OtherRequest): void {
  if (request.area === 'Territory names') throw new ApiError('conflict', 'Names of territories cannot be changed yet.');
  const { version, value } = currentOf(data, request.key);
  if (version !== request.seenVersion || value !== request.oldValue) {
    throw new ApiError('conflict', 'This setting changed after the request was made. Decline it, and ask again if it is still needed.');
  }
  data.settingVersions.push({
    key: request.key,
    version: version + 1,
    oldValue: value,
    newValue: request.newValue,
    reason: request.reason,
    changedBy: request.askedBy,
    changedAt: Date.now(),
    undoesVersion: request.undoes ? version : null,
    requestId: request.id,
  });
}

export function declineOther(id: string): Promise<OtherRequestView> {
  return as(['Owner'], (data, person) => {
    const request = findWaiting(data, id);
    if (request.askedById === person.id) throw new ApiError('not-allowed', 'Withdraw your own request instead.');
    close(request, 'declined', person);
    addAudit(data, person, 'Declined', request);
    return request;
  });
}

export function withdrawOther(id: string): Promise<OtherRequestView> {
  return as(MAY_ASK, (data, person) => {
    const request = findWaiting(data, id);
    if (request.askedById !== person.id) throw new ApiError('not-allowed', 'Only the person who asked can withdraw this.');
    close(request, 'withdrawn', person);
    addAudit(data, person, 'Withdrew', request);
    return request;
  });
}

/** Asks for the old value again, while the change is still the newest one. */
export function undoOther(id: string, reason: string): Promise<OtherRequestView> {
  return as(['Owner'], (data, asker, session) => {
    requireFreshCode(session);
    const original = find(data, id);
    if (!isCurrent(data, original)) throw new ApiError('conflict', 'This change can no longer be undone.');
    const details = describe(data, { area: original.area, key: original.key, value: original.oldValue }, 'back to');
    const request = add(data, asker, details, reason, original.id);
    addAudit(data, asker, 'Asked to undo', request, { title: original.title });
    return request;
  });
}

/** After a removal or a role change: closes what the person asked for and may not ask for any more. */
export function cancelOthers(data: SampleData, person: Person, approver: Person, reason: string): void {
  if (person.state === 'active' && roleIn(person.role, MAY_ASK)) return;
  for (const request of data.otherRequests) {
    if (request.status !== 'waiting' || request.askedById !== person.id) continue;
    close(request, 'cancelled', approver);
    addAudit(data, approver, 'Cancelled', request, { reason });
  }
}
