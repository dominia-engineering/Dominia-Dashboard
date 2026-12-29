import { ApiError } from '../shared/api-error';
import { LIMITS } from '../shared/limits';
import type { Role } from '../shared/roles';
import { addEvent } from './audit';
import {
  acceptProof,
  checkNotPaused,
  clearFailedTries,
  codeKey,
  countFailedTry,
  findByEmail,
  hashPassword,
  newRecoveryCodes,
  type Proof,
} from './credentials';
import { SAMPLE_CODE } from './seed';
import { endSessions, startSession } from './sessions';
import { prepareSampleInvite, respond } from './simulate';
import { read, update } from './store';
import type { Invite, PendingSignIn, Person, SampleData } from './types';

/** After the password: enter a code, or link an authenticator app first. */
export interface NextStep {
  pendingId: string;
  step: 'code' | 'link';
}

export interface InviteDetails {
  kind: Invite['kind'];
  role: Role;
  email: string;
  expiresAt: number;
}

type Extra = Partial<Pick<PendingSignIn, 'inviteToken' | 'newPasswordHash' | 'method'>>;

function addPending(data: SampleData, person: Person, step: NextStep['step'], extra: Extra = {}): NextStep {
  const id = crypto.randomUUID();
  data.pending.push({
    id,
    personId: person.id,
    step,
    inviteToken: null,
    newPasswordHash: null,
    method: 'Authenticator code',
    linkedAt: null,
    createdAt: Date.now(),
    ...extra,
  });
  return { pendingId: id, step };
}

function findPending(data: SampleData, id: string): { pending: PendingSignIn; person: Person } {
  const pending = data.pending.find((item) => item.id === id);
  const person = data.people.find((item) => item.id === pending?.personId);
  if (!pending || !person || Date.now() >= pending.createdAt + LIMITS.idleMs) {
    throw new ApiError('signed-out', 'Start again with the password.');
  }
  if (person.state === 'removed') throw new ApiError('removed', 'Access was removed.');
  return { pending, person };
}

function clearSignInTries(data: SampleData, person: Person): void {
  clearFailedTries(data, person.email);
  clearFailedTries(data, codeKey(person));
}

function removePending(data: SampleData, id: string): void {
  data.pending = data.pending.filter((item) => item.id !== id);
}

export function signIn(email: string, password: string): Promise<NextStep> {
  return respond('sign-in', async () => {
    checkNotPaused(read(), email);
    const hash = await hashPassword(password);
    const result = update((data) => {
      checkNotPaused(data, email);
      const person = findByEmail(data, email);
      if (!person || person.state === 'invited' || person.passwordHash !== hash) return countFailedTry(data, email, person);
      return addPending(data, person, 'code');
    }, { quiet: true });
    if (result instanceof ApiError) throw result;
    return result;
  });
}

/**
 * Signs in with a code. A recovery code means the phone is lost, so it signs nobody in yet:
 * the answer is one more step, to link a new phone.
 */
export function finishSignIn(pendingId: string, proof: Proof): Promise<NextStep | null> {
  return respond('sign-in', () => {
    const result = update((data) => {
      const { pending, person } = findPending(data, pendingId);
      checkNotPaused(data, codeKey(person));
      if (pending.step !== 'code' || !acceptProof(person, proof)) return countFailedTry(data, codeKey(person), person);
      clearSignInTries(data, person);
      removePending(data, pendingId);
      if (proof.kind === 'recovery') {
        // Whoever has the phone may also have a browser that is still signed in.
        endSessions(data, person.id, 'sign-in-reset');
        data.pending = data.pending.filter((item) => item.personId !== person.id);
        addEvent(data, person, 'Used a recovery code to sign in');
        return addPending(data, person, 'link', { method: 'Recovery code' });
      }
      startSession(data, person, 'Authenticator code');
      return null;
    });
    if (result instanceof ApiError) throw result;
    return result;
  });
}

function findInvite(data: SampleData, token: string): { invite: Invite; person: Person } {
  const invite = data.invites.find((item) => item.token === token);
  const person = data.people.find((item) => item.id === invite?.personId);
  if (invite?.used) throw new ApiError('invite-used', 'This invite was used.');
  // An unknown link gets the same answer as an expired one.
  if (!invite || !person) throw new ApiError('invite-expired', 'This invite expired.');
  if (Date.now() >= invite.expiresAt) {
    throw new ApiError(invite.kind === 'reset' ? 'reset-expired' : 'invite-expired', 'This link expired.');
  }
  return { invite, person };
}

export function openInvite(token: string): Promise<InviteDetails> {
  return respond('page data', () => {
    prepareSampleInvite(token);
    const { invite, person } = findInvite(read(), token);
    return { kind: invite.kind, role: person.role, email: person.email, expiresAt: invite.expiresAt };
  });
}

export function acceptInvite(token: string, password: string): Promise<NextStep> {
  return respond('other', async () => {
    if (password.length < LIMITS.minPasswordLength) throw new ApiError('invalid', 'The password is too short.');
    const hash = await hashPassword(password);
    return update((data) => {
      const { person } = findInvite(data, token);
      return addPending(data, person, 'link', { inviteToken: token, newPasswordHash: hash });
    }, { quiet: true });
  });
}

/** Links the authenticator app and returns the recovery codes. They are never returned again. */
export function linkAuthenticator(pendingId: string, code: string): Promise<string[]> {
  return respond('other', () => {
    const result = update((data) => {
      const { pending, person } = findPending(data, pendingId);
      checkNotPaused(data, codeKey(person));
      if (pending.step !== 'link' || pending.linkedAt) throw new ApiError('conflict', 'Already linked.');
      const invite = pending.inviteToken ? findInvite(data, pending.inviteToken).invite : null;
      if (code !== SAMPLE_CODE) return countFailedTry(data, codeKey(person), person);
      clearSignInTries(data, person);
      if (invite) {
        invite.used = true;
        addEvent(data, person, invite.kind === 'reset' ? 'Used the reset link' : 'Used the invite link');
      }
      addEvent(data, person, 'Linked a new authenticator app');
      pending.linkedAt = Date.now();
      person.state = 'active';
      if (pending.newPasswordHash) person.passwordHash = pending.newPasswordHash;
      person.authenticatorLinked = true;
      person.recoveryCodes = newRecoveryCodes();
      return [...person.recoveryCodes];
    });
    if (result instanceof ApiError) throw result;
    return result;
  });
}

/** Signs in after the recovery codes are saved. */
export function finishLinking(pendingId: string): Promise<void> {
  return respond('other', () =>
    update((data) => {
      const { pending, person } = findPending(data, pendingId);
      if (!pending.linkedAt) throw new ApiError('conflict', 'Link an authenticator app first.');
      removePending(data, pendingId);
      // The code was entered before the recovery codes were saved.
      startSession(data, person, pending.method, pending.linkedAt);
    }),
  );
}
