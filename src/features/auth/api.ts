/** Every sign-in call to the backend. The session is a cookie that only the browser and the backend see. */
import { get, onRefresh, onSessionDoubt, send } from '../../shared/api-client';
import type { Invite, LinkStep, NextStep, Proof, SessionInfo } from './types';

export const getSession = (): Promise<SessionInfo> => get('/auth/session');
export const keepSessionActive = (): Promise<void> => send('/auth/keep-active');
export const signOut = (): Promise<void> => send('/auth/sign-out');
export const confirmCode = (proof: Proof): Promise<void> => send('/auth/confirm-code', { proof });

export function onSessionChange(listener: () => void): () => void {
  const stops = [onRefresh(listener), onSessionDoubt(listener)];
  return () => stops.forEach((stop) => stop());
}

export const signIn = (email: string, password: string): Promise<NextStep> => send('/auth/sign-in', { email, password });
/** Signs in, or returns the step to link a new phone after a recovery code. */
export const finishSignIn = async (pendingId: string, proof: Proof): Promise<NextStep | null> =>
  (await send<{ next: NextStep | null }>('/auth/verify-code', { pendingId, proof })).next;

export const openInvite = (token: string): Promise<Invite> => send('/auth/open-invite', { token });
export const acceptInvite = (token: string, password: string): Promise<LinkStep> =>
  send('/auth/accept-invite', { token, password });
export const linkAuthenticator = async (pendingId: string, code: string): Promise<string[]> =>
  (await send<{ recoveryCodes: string[] }>('/auth/link-authenticator', { pendingId, code })).recoveryCodes;
export async function finishLinking(pendingId: string): Promise<void> {
  await send('/auth/finish-linking', { pendingId });
}
