/** Every Approvals call to the backend. Replace the bodies when the real backend exists. */
import * as backend from '../../sample-backend';
import type { ApprovalRequest } from './types';

export const listRequests = (): Promise<ApprovalRequest[]> => backend.listRequests();
export const onRequestsChange = (listener: () => void): (() => void) => backend.subscribe(listener);

export async function approve(id: string): Promise<void> {
  await backend.approveRequest(id);
}

export async function decline(id: string): Promise<void> {
  await backend.declineRequest(id);
}

/** Takes back your own request. */
export async function withdraw(id: string): Promise<void> {
  await backend.withdrawRequest(id);
}

/** Asks to put the old value back. It needs approval like any other change. */
export async function askToUndo(id: string, reason: string): Promise<void> {
  await backend.requestUndo(id, reason);
}
