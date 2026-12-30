import { ApiError } from '../shared/api-error';
import { LIMITS } from '../shared/limits';
import { roleIn, type Role } from '../shared/roles';
import { addEvent } from './audit';
import { acceptProof, checkNotPaused, clearFailedTries, confirmKey, countFailedTry, type Proof } from './credentials';
import { respond } from './simulate';
import { read, sessionCookie, update } from './store';
import type { Person, SampleData, Session, SessionEnd, SignIn } from './types';

export type SessionInfo =
  | {
      state: 'signed-in';
      person: { id: string; name: string; role: Role };
      idleEndsAt: number;
      endsAt: number;
    }
  | { state: 'signed-out'; reason: SessionEnd | null };

function endOf(session: Session, now: number): SessionEnd | null {
  if (session.ended) return session.ended;
  if (now >= session.startedAt + LIMITS.sessionMs) return 'time-limit';
  if (now >= session.lastActiveAt + LIMITS.idleMs) return 'idle';
  return null;
}

function findSession(data: SampleData): Session | undefined {
  const id = sessionCookie.get();
  return data.sessions.find((session) => session.id === id);
}

export function startSession(data: SampleData, person: Person, method: SignIn['method'], lastCodeAt = Date.now()): void {
  const now = Date.now();
  const id = crypto.randomUUID();
  data.sessions.push({ id, personId: person.id, startedAt: now, lastActiveAt: now, lastCodeAt, ended: null });
  person.signIns.unshift({ at: now, method });
  sessionCookie.set(id);
}

export function endSessions(data: SampleData, personId: string, reason: SessionEnd): void {
  for (const session of data.sessions) {
    if (session.personId === personId) session.ended ??= reason;
  }
}

/** The rule check behind every staff call: a live session, and a role that is allowed. */
export function requireRole(data: SampleData, allowed: readonly Role[]): { person: Person; session: Session } {
  const session = findSession(data);
  const person = data.people.find((item) => item.id === session?.personId);
  if (!session || !person || endOf(session, Date.now())) throw new ApiError('signed-out', 'Sign in first.');
  if (!roleIn(person.role, allowed)) throw new ApiError('not-allowed', `The ${person.role} role cannot do this.`);
  return { person, session };
}

export function requireFreshCode(session: Session): void {
  if (Date.now() - session.lastCodeAt > LIMITS.freshCodeMs) throw new ApiError('code-needed', 'Enter a new code.');
}

export function getSession(): Promise<SessionInfo> {
  return respond('other', () => {
    const data = read();
    const session = findSession(data);
    if (!session) return { state: 'signed-out', reason: null };
    const person = data.people.find((item) => item.id === session.personId);
    const reason = endOf(session, Date.now());
    if (reason || !person) return { state: 'signed-out', reason };
    return {
      state: 'signed-in',
      person: { id: person.id, name: person.name, role: person.role },
      idleEndsAt: session.lastActiveAt + LIMITS.idleMs,
      endsAt: session.startedAt + LIMITS.sessionMs,
    };
  });
}

/** Records activity. It cannot bring back a session that is already over. */
export async function keepSessionActive(): Promise<void> {
  update(
    (data) => {
      const session = findSession(data);
      if (session && !endOf(session, Date.now())) session.lastActiveAt = Date.now();
    },
    { quiet: true },
  );
}

export async function signOut(): Promise<void> {
  update(
    (data) => {
      const session = findSession(data);
      if (session) session.ended ??= 'signed-out';
    },
    { quiet: true },
  );
  sessionCookie.clear();
}

/** Asks a signed-in person for the code again before a high-impact action. */
export function confirmCode(proof: Proof): Promise<void> {
  return respond('other', () => {
    const failure = update((data) => {
      const session = findSession(data);
      const person = data.people.find((item) => item.id === session?.personId);
      if (!session || !person || endOf(session, Date.now())) throw new ApiError('signed-out', 'Sign in first.');
      checkNotPaused(data, confirmKey(person));
      if (!acceptProof(person, proof)) return countFailedTry(data, confirmKey(person), person, person);
      clearFailedTries(data, confirmKey(person));
      if (proof.kind === 'recovery') addEvent(data, person, 'Used a recovery code to confirm an action');
      session.lastCodeAt = Date.now();
      session.lastActiveAt = Date.now();
      return null;
    }, { quiet: true });
    if (failure) throw failure;
  });
}
