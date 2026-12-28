/** Every sign-in call to the backend. Replace the bodies when the real backend exists. */
import * as backend from '../../sample-backend';
import type { Invite, NextStep, Proof, SessionInfo } from './types';

export const getSession = (): Promise<SessionInfo> => backend.getSession();
export const onSessionChange = (listener: () => void): (() => void) => backend.subscribe(listener);
export const keepSessionActive = (): Promise<void> => backend.keepSessionActive();
export const signOut = (): Promise<void> => backend.signOut();
export const confirmCode = (proof: Proof): Promise<void> => backend.confirmCode(proof);

export const signIn = (email: string, password: string): Promise<NextStep> => backend.signIn(email, password);
/** Signs in, or returns the step to link a new phone after a recovery code. */
export const finishSignIn = (pendingId: string, proof: Proof): Promise<NextStep | null> =>
  backend.finishSignIn(pendingId, proof);

export const openInvite = (token: string): Promise<Invite> => backend.openInvite(token);
export const acceptInvite = (token: string, password: string): Promise<NextStep> => backend.acceptInvite(token, password);
export const linkAuthenticator = (pendingId: string, code: string): Promise<string[]> =>
  backend.linkAuthenticator(pendingId, code);
export const finishLinking = (pendingId: string): Promise<void> => backend.finishLinking(pendingId);
