/** Every Approvals call to the backend. */
import { change, get, onRefresh } from '../../shared/api-client';
import type { ApprovalRequest } from './types';

const one = (id: string, action: string) => `/approvals/${encodeURIComponent(id)}/${action}`;

export const listRequests = (): Promise<ApprovalRequest[]> => get('/approvals');
export const onRequestsChange = onRefresh;

export async function approve(id: string): Promise<void> {
  await change(one(id, 'approve'));
}

export async function decline(id: string): Promise<void> {
  await change(one(id, 'decline'));
}

/** Takes back your own request. */
export async function withdraw(id: string): Promise<void> {
  await change(one(id, 'withdraw'));
}

/** Asks to put the old value back. It needs approval like any other change. */
export async function askToUndo(id: string, reason: string): Promise<void> {
  await change(one(id, 'undo'), { reason });
}

/** Emails a new invite or reset link. Returns whether the email was sent this time. */
export async function sendEmail(id: string): Promise<boolean> {
  const { linkEmail } = await change<ApprovalRequest>(one(id, 'send-email'));
  return linkEmail === 'sent';
}
