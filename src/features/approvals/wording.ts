import type { ApprovalRequest, RequestStatus } from './types';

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
  }
}

/** Who is affected, and how, if this is approved. */
export function effectOf({ action, personName, email, role, hasJoined }: ApprovalRequest): Text {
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

/** What came of a request that is no longer waiting. */
export function outcomeOf(request: ApprovalRequest): Text {
  if (request.status === 'cancelled') {
    return {
      title: 'Nothing changed',
      help: `Cancelled, because access for ${request.personName} was removed or ${request.askedBy} is no longer an Owner. The audit log says which.`,
    };
  }
  if (request.status !== 'approved') return { title: 'Nothing changed', help: `This request was ${request.status}.` };
  if (!request.isCurrent) {
    return { title: 'Changed again since', help: `This took effect, but something about ${request.personName} changed later.` };
  }
  return { title: effectOf(request).title, help: 'The change took effect when it was approved.' };
}

/** The old and new value of a request that is no longer waiting, the one that counts first. */
export function resultOf({ status, isCurrent, oldValue, newValue }: ApprovalRequest): [string, string][] {
  if (status !== 'approved') return [['Asked for', newValue], ['Old value', oldValue]];
  return [[isCurrent ? 'Now' : 'Changed to', newValue], ['Was', oldValue]];
}

/** The second line of a row in the list. */
export function summaryOf(request: ApprovalRequest): string {
  const { status, askedBy, askedByYou, decidedBy, area } = request;
  if (status === 'waiting') return `${area}, asked by ${askedByYou ? 'you' : askedBy}`;
  if (status === 'withdrawn') return `Withdrawn by ${askedBy}`;
  if (status === 'cancelled') return `Cancelled, asked by ${askedBy}`;
  return `${STATUS[status]} by ${decidedBy}, asked by ${askedBy}`;
}

export const isForYou = ({ status, askedByYou, aboutYou }: ApprovalRequest) => status === 'waiting' && !askedByYou && !aboutYou;
