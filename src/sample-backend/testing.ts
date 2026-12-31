import { vi } from 'vitest';
import { approveRequest, listRequests, requestOtherChange, requestUndo } from './index';
import type { TeamAction } from './types';
import { startSession } from './sessions';
import { read, sessionCookie, update } from './store';

/** Test helpers. Nothing in the app imports this file. */

/** Signs a sample person in to this tab without the sign-in screens. */
export function signInAs(personId: string): string {
  update((data) => {
    const person = data.people.find((item) => item.id === personId);
    if (!person) throw new Error(`No sample person called ${personId}.`);
    startSession(data, person, 'Authenticator code');
  });
  return sessionCookie.get() ?? '';
}

export function waitingRequest(personName: string, action?: TeamAction) {
  const found = read().requests.find(
    (request) => request.status === 'waiting' && request.personName === personName && (!action || request.action === action),
  );
  if (!found) throw new Error(`No waiting request for ${personName}.`);
  return found;
}

/** Saves a value the only way there is: Jon asks and Tomas approves. An undo is asked by Mira. */
export async function saveSetting(key: string, value: string, reason: string, { isUndo = false } = {}): Promise<void> {
  const mine = sessionCookie.get();
  signInAs(isUndo ? 'mira' : 'jon');
  const undone = isUndo && (await listRequests()).find(({ area, undo }) => area === 'App config' && undo === 'possible');
  const { id } = undone ? await requestUndo(undone.id, reason) : await requestOtherChange({ area: 'App config', key, value, reason });
  signInAs('tomas');
  await approveRequest(id);
  if (mine) sessionCookie.set(mine);
}

/**
 * Does something the way another Owner would in a second tab: its own copy of the backend and
 * its own session. This tab hears about it when the person comes back to it.
 */
export async function inAnotherTab(ownerId: string, work: (backend: typeof import('./index')) => Promise<unknown>) {
  const mine = sessionCookie.get();
  vi.resetModules();
  const otherTab = await import('./index');
  const otherHelpers = await import('./testing');
  otherHelpers.signInAs(ownerId);
  const working = work(otherTab);
  if (mine) sessionCookie.set(mine);
  else sessionCookie.clear();
  await working;
  window.dispatchEvent(new StorageEvent('storage', { key: null }));
  // The person comes back to this tab, and its pages load again a moment later.
  window.dispatchEvent(new Event('focus'));
  await new Promise((resolve) => setTimeout(resolve, 100));
}

export const decideInAnotherTab = (ownerId: string, requestId: string, decision: 'approve' | 'decline') =>
  inAnotherTab(ownerId, (tab) => (decision === 'approve' ? tab.approveRequest(requestId) : tab.declineRequest(requestId)));
