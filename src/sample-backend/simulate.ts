import { ApiError } from '../shared/api-error';
import { LIMITS } from '../shared/limits';
import { SAMPLE_INVITE, addSampleInvite } from './sample-invites';
import { read, sessionCookie, update } from './store';

/**
 * Makes hard-to-reach states easy to open: add ?sample=<state> to an address.
 * The README lists every state.
 */
function sampleState(): string | null {
  return new URLSearchParams(window.location.search).get('sample');
}

const RESPONSE_DELAY_MS = import.meta.env.MODE === 'test' ? 0 : 250;

/** States that move the session's clocks do it once per page load, so the screen still works afterwards. */
let sessionStateApplied = false;

function applySessionState(): void {
  const id = sessionCookie.get();
  const state = sampleState();
  if (sessionStateApplied || !id || !state) return;
  const now = Date.now();
  update(
    (data) => {
      const session = data.sessions.find((item) => item.id === id && item.ended === null);
      if (!session) return;
      if (state === 'idle-warning') session.lastActiveAt = now - (LIMITS.idleMs - LIMITS.idleWarningMs) - 1000;
      else if (state === 'signed-out') session.lastActiveAt = now - LIMITS.idleMs;
      else if (state === 'old-code') session.lastCodeAt = now - LIMITS.freshCodeMs - 1000;
      else return;
      sessionStateApplied = true;
    },
    { quiet: true },
  );
}

type Kind = 'page data' | 'team change' | 'sign-in' | 'other';

/** Every backend call goes through here: a short wait, then the real rules. */
export async function respond<T>(kind: Kind, work: () => T | Promise<T>): Promise<T> {
  applySessionState();
  const state = sampleState();
  if (kind === 'page data' && state === 'loading') return new Promise<never>(() => undefined);
  if (RESPONSE_DELAY_MS > 0) await new Promise((resolve) => setTimeout(resolve, RESPONSE_DELAY_MS));
  if ((kind === 'page data' && state === 'error') || (kind === 'team change' && state === 'send-error')) {
    throw new ApiError('unavailable', 'The sample backend did not answer.');
  }
  if (kind === 'sign-in' && state === 'paused') {
    throw new ApiError('paused', 'Sign-in is paused.', Date.now() + LIMITS.pauseMs);
  }
  if (kind === 'sign-in' && state === 'removed') throw new ApiError('removed', 'Access was removed.');
  return work();
}

export function showEmpty(): boolean {
  return sampleState() === 'empty';
}

export const emailFails = (): boolean => sampleState() === 'email-fails';

/** /join#sample-invite always works at first: the invite is added when the link is opened. */
export function prepareSampleInvite(token: string): void {
  if (token !== SAMPLE_INVITE) return;
  if (!read().invites.some((invite) => invite.token === SAMPLE_INVITE)) update(addSampleInvite);
}
