import { ApiError } from '../shared/api-error';
import { LIMITS } from '../shared/limits';
import { addEvent } from './audit';
import { SAMPLE_CODE } from './seed';
import type { Person, SampleData } from './types';

/**
 * Sample only. A real backend uses a random salt per person and never sends a hash to a browser.
 * Hashing here only keeps typed passwords from sitting in localStorage as plain text.
 */
export async function hashPassword(password: string): Promise<string> {
  const text = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', text.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: text.encode('dominia-sample'), iterations: 100_000 },
    key,
    256,
  );
  return Array.from(new Uint8Array(bits), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export const cleanEmail = (email: string) => email.trim().toLowerCase();

/** The current holder of an email. A removed person is found only when nobody else has the address. */
export function findByEmail(data: SampleData, email: string): Person | undefined {
  const matches = data.people.filter((person) => person.email === cleanEmail(email));
  return matches.find((person) => person.state !== 'removed') ?? matches.at(-1);
}

/** Codes have their own counts, at sign-in and while signed in, so a stranger cannot use them up. No email looks like these. */
export const codeKey = (person: Person) => `code:${person.id}`;
export const confirmKey = (person: Person) => `confirm:${person.id}`;

/**
 * Wrong passwords count per email, whether or not the account exists. The real backend counts them for each
 * internet address, and in total with a higher limit; here there is one address only.
 */
export function checkNotPaused(data: SampleData, email: string): void {
  const pausedUntil = data.tries[cleanEmail(email)]?.pausedUntil;
  if (pausedUntil && pausedUntil > Date.now()) throw new ApiError('paused', 'Sign-in is paused.', pausedUntil);
}

/** Counts a failed try and returns the error to throw once the count is saved. A pause of someone on the team is one entry. */
export function countFailedTry(data: SampleData, email: string, person?: Person, signedIn: Person | null = null): ApiError {
  const key = cleanEmail(email);
  const previous = data.tries[key];
  const count = previous && previous.pausedUntil === null ? previous.count + 1 : 1;
  const pausedUntil = count >= LIMITS.maxFailedTries ? Date.now() + LIMITS.pauseMs : null;
  data.tries[key] = { count, pausedUntil };
  if (pausedUntil && person && person.state !== 'removed') {
    addEvent(data, signedIn, `${signedIn ? 'Entering a code' : 'Sign-in'} was paused for ${person.name}`, `${count} failed tries`);
  }
  return pausedUntil
    ? new ApiError('paused', 'Sign-in is paused.', pausedUntil)
    : new ApiError('no-match', 'That did not match.');
}

export function clearFailedTries(data: SampleData, email: string): void {
  data.tries = Object.fromEntries(Object.entries(data.tries).filter(([key]) => key !== cleanEmail(email)));
}

export interface Proof {
  kind: 'code' | 'recovery';
  value: string;
}

/**
 * True when the code is right. A recovery code is used up here. The real backend also accepts each code from
 * the app only once; here every account has one fixed code, so that rule cannot be shown.
 */
export function acceptProof(person: Person, proof: Proof): boolean {
  if (!person.authenticatorLinked) return false;
  if (proof.kind === 'code') return proof.value === SAMPLE_CODE;
  const typed = proof.value.replace(/[^a-z0-9]/gi, '').toUpperCase();
  const index = person.recoveryCodes.findIndex((code) => code.replace('-', '') === typed);
  if (index === -1) return false;
  person.recoveryCodes.splice(index, 1);
  return true;
}

export function newRecoveryCodes(): string[] {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from({ length: 8 }, () => {
    const bytes = crypto.getRandomValues(new Uint8Array(8));
    const text = Array.from(bytes, (byte) => letters.charAt(byte % letters.length)).join('');
    return `${text.slice(0, 4)}-${text.slice(4)}`;
  });
}
