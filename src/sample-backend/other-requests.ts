/** Requests about settings and territory names. Owners and Operations ask, and only another Owner approves. */
import { ApiError } from '../shared/api-error';
import { LIMITS } from '../shared/limits';
import { roleIn, type Role } from '../shared/roles';
import { addAudit } from './audit';
import { close, required } from './request-steps';
import { requireFreshCode, requireRole } from './sessions';
import { newestVersion, SETTINGS } from './settings';
import { respond } from './simulate';
import { update } from './store';
import type { OtherRequest, Person, SampleData, Session } from './types';

export const MAY_ASK: readonly Role[] = ['Owner', 'Operations'];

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

export const waitsFor = (data: SampleData, { area, key }: Pick<OtherRequest, 'area' | 'key'>) =>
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
    const old = territoryName(data, key);
    if (value === old) throw new ApiError('invalid', 'Choose a different name.');
    if (waitsFor(data, { area, key })) throw new ApiError('conflict', 'A request for this territory is already waiting.');
    const title = `Rename ${old} ${verb} ${value}`;
    return { area, action: 'rename-territory', title, subject: old, key, seenVersion: 0, oldValue: old, newValue: value };
  }
  const { name, version, value: old } = currentOf(data, key);
  if (waitsFor(data, { area, key })) throw new ApiError('conflict', 'A request for this setting is already waiting.');
  if (value === old) throw new ApiError('invalid', 'Choose a different value.');
  const title = `Change ${name} ${verb} ${value}`;
  return { area, action: 'change-setting', title, subject: name, key, seenVersion: version, oldValue: old, newValue: value };
}

function territoryName(data: SampleData, id: string): string {
  const territory = data.territories.find((item) => item.id === id);
  if (!territory) throw new ApiError('not-found', 'This territory does not exist.');
  return territory.name;
}

/** Hidden characters and signs, as in territories.area.ts of the backend. */
const HIDDEN: readonly RegExp[] = [
  /\p{Cs}/u,
  /(?!\u200c|\u200d|\ufe0e|\ufe0f)\p{Default_Ignorable_Code_Point}/u,
  /[\u2800\ufff9-\ufffb\u{1d159}]/u,
  /(?:^|[ \p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}\p{N}\p{P}\u0300-\u036f])(?:\u200c|\u200d|\ufe0e|\ufe0f)|(?:\u200c|\u200d){2}|(?:\u200c|\u200d)(?:\ufe0e|\ufe0f)|(?:\u200c|\u200d)(?: |$)/u,
  /(?:(?=\p{M})\p{Script=Inherited}){4}/u,
  /^\$t:/,
];

/** Not for undo, which brings back exactly the old name. */
function cleanName(typed: string): string {
  const name = typed.normalize('NFC').replace(/\p{Zs}+/gu, ' ').trim();
  const { min, max } = LIMITS.territoryName;
  if (name.length < min || name.length > max || /[\p{Cc}\p{Zl}\p{Zp}\p{Bidi_Control}]/u.test(name)) {
    throw new ApiError('invalid', `Choose a territory and a name of ${min} to ${max} characters, on one line.`);
  }
  if (!/[^\p{C}\p{Z}\p{Default_Ignorable_Code_Point}\u2800]/u.test(name)) {
    throw new ApiError('invalid', 'This name would look empty. Use characters that can be seen.');
  }
  if (HIDDEN.some((rule) => rule.test(name))) {
    throw new ApiError('invalid', 'This name has hidden characters or signs that cannot be used. Type it again.');
  }
  return name;
}

/** Counts a call of this person, also one that is refused later. Saved apart, because a refused change saves nothing. */
function countAsk({ alsoOwners }: { alsoOwners: boolean }): void {
  update(
    (data) => {
      const { person } = requireRole(data, MAY_ASK);
      if (person.role === 'Owner' && !alsoOwners) return;
      const now = Date.now();
      const recent = (data.asks[person.id] ?? []).filter((at) => now - at < LIMITS.askWindowMs);
      if (recent.length >= LIMITS.asksPerMinute) {
        const retryAt = Math.min(...recent) + LIMITS.askWindowMs;
        throw new ApiError('paused', `You can do this ${LIMITS.asksPerMinute} times a minute. Wait a moment and try again.`, retryAt);
      }
      data.asks[person.id] = [...recent, now];
    },
    { quiet: true },
  );
}

function requireRoomToAsk(data: SampleData, asker: Person): void {
  const waiting = data.otherRequests.filter((request) => request.status === 'waiting' && request.askedById === asker.id).length;
  if (waiting >= LIMITS.maxWaitingRequests) {
    throw new ApiError('conflict', `You already have ${waiting} requests waiting. Withdraw one, or wait until some are decided.`);
  }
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

function isCurrent(data: SampleData, { id, area, key, newValue }: OtherRequest): boolean {
  if (area === 'App config') return newestVersion(data, key)?.requestId === id;
  return data.territories.some((territory) => territory.id === key && territory.renamedBy === id && territory.name === newValue);
}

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

function as(
  allowed: readonly Role[],
  work: (data: SampleData, person: Person, session: Session) => OtherRequest,
  before: () => void = () => undefined,
): Promise<OtherRequestView> {
  return respond('team change', () => {
    before();
    return update((data) => {
      const { person, session } = requireRole(data, allowed);
      return viewOther(data, work(data, person, session), person);
    });
  });
}

/** Asks for a change. The real backend has a route only for the name of a territory: tests call this for a setting. */
export function requestOtherChange(input: NewOtherRequest): Promise<OtherRequestView> {
  return as(
    MAY_ASK,
    (data, asker, session) => {
      requireFreshCode(session);
      required(input.reason, 'The reason');
      const value = input.area === 'Territory names' ? cleanName(input.value) : input.value;
      const details = describe(data, { ...input, value });
      requireRoomToAsk(data, asker);
      const request = add(data, asker, details, input.reason, null);
      addAudit(data, asker, 'Asked', request);
      return request;
    },
    () => countAsk({ alsoOwners: true }),
  );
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
    if (request.area === 'Territory names') rename(data, request);
    else save(data, request);
    close(request, 'approved', person);
    addAudit(data, person, 'Approved', request);
    return request;
  });
}

/** Changes the name, unless it is no longer the old one. */
function rename(data: SampleData, request: OtherRequest): void {
  const territory = data.territories.find(({ id }) => id === request.key);
  if (!territory) throw new ApiError('conflict', 'This territory no longer exists. Decline the request.');
  if (territory.name !== request.oldValue) {
    throw new ApiError('conflict', 'The name of this territory changed after the request was made. Decline it, and ask again if it is still needed.');
  }
  territory.name = request.newValue;
  territory.renamedBy = request.id;
}

/** Saves the approved value as a new version. */
function save(data: SampleData, request: OtherRequest): void {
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
  return as(
    MAY_ASK,
    (data, person) => {
      const request = findWaiting(data, id);
      if (request.askedById !== person.id) throw new ApiError('not-allowed', 'Only the person who asked can withdraw this.');
      close(request, 'withdrawn', person);
      addAudit(data, person, 'Withdrew', request);
      return request;
    },
    () => countAsk({ alsoOwners: false }),
  );
}

/** Asks for the old value again, while the change is still the newest one. */
export function undoOther(id: string, reason: string): Promise<OtherRequestView> {
  return as(['Owner'], (data, asker, session) => {
    requireFreshCode(session);
    const original = find(data, id);
    if (!isCurrent(data, original)) throw new ApiError('conflict', 'This change can no longer be undone.');
    const details = describe(data, { area: original.area, key: original.key, value: original.oldValue }, 'back to');
    requireRoomToAsk(data, asker);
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
