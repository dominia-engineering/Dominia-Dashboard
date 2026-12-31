import type { Role } from '../../shared/roles';
import type { ApprovalRequest, OtherRequest, RequestStatus } from './types';

interface Text {
  title: string;
  help: string;
}

export const STATUS: Record<RequestStatus, string> = {
  waiting: 'Waiting',
  approved: 'Approved',
  declined: 'Declined',
  withdrawn: 'Withdrawn',
  cancelled: 'Cancelled',
};

/** The person, setting or territory it is about. The subject of a rename is the old name, so that one is not used here. */
export function subjectOf(request: ApprovalRequest): string {
  if (request.area === 'Team') return request.personName;
  return request.action === 'rename-territory' ? 'this territory' : request.subject;
}

/** The button names the action, so nobody approves something without reading what it is. */
export function approveLabel(request: ApprovalRequest): string {
  if (request.undoes) return 'Approve the undo';
  switch (request.action) {
    case 'invite':
      return 'Approve the invite';
    case 'change-role':
      return 'Approve the role change';
    case 'reset-sign-in':
      return 'Approve the reset';
    case 'remove-access':
      return 'Approve the removal';
    case 'change-setting':
      return 'Approve the new value';
    case 'rename-territory':
      return 'Approve the new name';
  }
}

/** Who is affected, and how, if this is approved. */
export function effectOf(request: ApprovalRequest): Text {
  if (request.area !== 'Team') return otherEffectOf(request);
  const { action, personName, email, role, hasJoined } = request;
  switch (action) {
    case 'invite':
      return { title: `${personName} can join the team`, help: `An invite goes to ${email} and lasts 24 hours.` };
    case 'change-role':
      return { title: `${personName} can open the ${role} pages`, help: 'The menu changes as soon as this is approved.' };
    case 'reset-sign-in':
      return {
        title: `${personName} is signed out everywhere`,
        help: 'They get a link that lasts 24 hours, to set a new password and link an authenticator app.',
      };
    case 'remove-access':
      return hasJoined
        ? { title: `${personName} is signed out everywhere`, help: 'They cannot sign in again.' }
        : { title: `${personName} cannot join`, help: 'The invite link stops working.' };
  }
}

function otherEffectOf({ action }: OtherRequest): Text {
  if (action === 'change-setting') {
    return {
      title: 'The new value is saved in App config',
      help: 'The game does not use saved values yet, so nothing changes for players.',
    };
  }
  return {
    title: 'Players see the new name at once',
    help: 'Only the name changes. The owner, borders, contests and old activity entries stay the same.',
  };
}

/** What came of a request that is no longer waiting. */
export function outcomeOf(request: ApprovalRequest): Text {
  const { area, askedBy } = request;
  if (request.status === 'cancelled') {
    // Operations reads this too, and cannot open the audit log.
    if (area !== 'Team') return { title: 'Nothing changed', help: `Cancelled, because ${askedBy} may no longer ask for this.` };
    return {
      title: 'Nothing changed',
      help: `Cancelled, because access for ${request.personName} was removed or ${askedBy} is no longer an Owner. The audit log says which.`,
    };
  }
  if (request.status !== 'approved') return { title: 'Nothing changed', help: `This request was ${request.status}.` };
  if (request.action === 'rename-territory') {
    return request.isCurrent
      ? { title: 'Players see the new name', help: 'Only the name changed. The owner, borders, contests and old activity entries stayed the same.' }
      : { title: 'Changed again since', help: 'This took effect, but this territory got another name later or no longer exists.' };
  }
  if (!request.isCurrent) {
    const what = area === 'Team' ? `something about ${request.personName}` : request.subject;
    return { title: 'Changed again since', help: `This took effect, but ${what} changed later.` };
  }
  if (area !== 'Team') return effectOf(request);
  return { title: effectOf(request).title, help: 'The change took effect when it was approved.' };
}

/** The old and new value of a request that is no longer waiting, the one that counts first. */
export function resultOf({ area, status, isCurrent, oldValue, newValue }: ApprovalRequest): [string, string][] {
  if (status !== 'approved') return [['Asked for', newValue], ['Old value', oldValue]];
  // A saved setting is not what the game uses now. A new role or name is.
  const now = area === 'App config' ? 'Saved now' : 'Now';
  return [[isCurrent ? now : 'Changed to', newValue], ['Was', oldValue]];
}

/** The second line of a row in the list. */
export function summaryOf(request: ApprovalRequest): string {
  const { status, askedBy, askedByYou, decidedBy, area } = request;
  if (status === 'waiting') return `${area}, asked by ${askedByYou ? 'you' : askedBy}`;
  if (status === 'withdrawn') return `Withdrawn by ${askedBy}`;
  if (status === 'cancelled') return `Cancelled, asked by ${askedBy}`;
  return `${STATUS[status]} by ${decidedBy}, asked by ${askedBy}`;
}

/** Whether this person can decide it. Only Owners decide, in every area. */
export const isForYou = ({ status, askedByYou, aboutYou }: ApprovalRequest, role: Role) =>
  role === 'Owner' && status === 'waiting' && !askedByYou && !aboutYou;
