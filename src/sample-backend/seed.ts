import type { Role } from '../shared/roles';
import type { Person, SampleData, SignIn } from './types';

const DAY = 24 * 60 * 60_000;

/** The code that every sample account accepts in place of a real authenticator app. */
export const SAMPLE_CODE = '417205';
/** "field-desk-2026", hashed with hashPassword. Used by the three sample logins only. */
const SAMPLE_PASSWORD_HASH = 'b7283bf54f57ed2b8ac06473f233b3baf3064d400bece2bde56fbc953ad9db46';

export const SIGN_IN_SET_UP = 'Password set and authenticator app linked';
export const SIGN_IN_RESET = 'Must set a new password and link an authenticator app again';

export const DATA_VERSION = 4;

/** A clock time today, or a few minutes ago when that time has not come yet. */
function today(now: number, hours: number, minutes: number): number {
  const at = new Date(now);
  at.setHours(hours, minutes, 0, 0);
  return at.getTime() <= now ? at.getTime() : now - 5 * 60_000;
}

function daysAgo(now: number, days: number, hours: number, minutes: number): number {
  const at = new Date(now);
  at.setDate(at.getDate() - days);
  at.setHours(hours, minutes, 0, 0);
  return at.getTime();
}

function person(name: string, role: Role, signInTimes: number[], recoveryCodes: string[] | null = null): Person {
  const signIns: SignIn[] = signInTimes.map((at) => ({ at, method: 'Authenticator code' }));
  return {
    id: name.toLowerCase(),
    name,
    email: `${name.toLowerCase()}@example.com`,
    role,
    state: 'active',
    passwordHash: recoveryCodes ? SAMPLE_PASSWORD_HASH : null,
    authenticatorLinked: true,
    recoveryCodes: recoveryCodes ?? [],
    signIns,
  };
}

export function seed(now: number): SampleData {
  const askedAt = daysAgo(now, 1, 16, 20);
  const reset = {
    title: 'Reset two-step sign-in for Lena',
    oldValue: SIGN_IN_SET_UP,
    newValue: SIGN_IN_RESET,
    reason: 'Lena has a new phone',
  };
  return {
    version: DATA_VERSION,
    revision: 0,
    people: [
      person('Mira', 'Owner', [daysAgo(now, 1, 9, 2), daysAgo(now, 2, 8, 55)], ['MIRA-1111', 'MIRA-2222']),
      person('Tomas', 'Owner', [today(now, 8, 30), daysAgo(now, 1, 8, 41)], ['TOMA-1111', 'TOMA-2222']),
      person('Jon', 'Operations', [today(now, 9, 5), daysAgo(now, 1, 9, 10)], ['JONO-1111', 'JONO-2222']),
      person('Lena', 'Moderator', [daysAgo(now, 1, 14, 12), daysAgo(now, 2, 10, 3)]),
      person('Ravi', 'Marketing', [daysAgo(now, 1, 11, 47)]),
      person('Asha', 'Support', [today(now, 9, 20), daysAgo(now, 1, 9, 18)]),
      person('Nia', 'Viewer', [daysAgo(now, 3, 15, 30)]),
    ],
    invites: [],
    sessions: [],
    pending: [],
    tries: {},
    requests: [
      {
        id: 'request-lena-reset',
        area: 'Team',
        action: 'reset-sign-in',
        personId: 'lena',
        personName: 'Lena',
        email: 'lena@example.com',
        role: 'Moderator',
        ...reset,
        hasJoined: true,
        undoes: null,
        askedById: 'tomas',
        askedBy: 'Tomas',
        askedByRole: 'Owner',
        askedAt,
        status: 'waiting',
        decidedBy: null,
        decidedAt: null,
      },
    ],
    otherRequests: [],
    settingVersions: [],
    territories: [
      { id: 'territory-1', name: 'Old Harbour', city: 'Riverton', district: 'Docks', renamedBy: null },
      { id: 'territory-2', name: 'North Gate', city: 'Riverton', district: null, renamedBy: null },
      { id: 'territory-3', name: 'The Old Mill', city: 'Eastfield', district: 'Hillside', renamedBy: null },
    ],
    asks: {},
    overrides: null,
    audit: [
      {
        id: 'audit-lena-reset',
        at: askedAt,
        who: 'Tomas',
        what: `Asked: ${reset.title}`,
        oldValue: reset.oldValue,
        newValue: reset.newValue,
        reason: reset.reason,
        requestId: 'request-lena-reset',
      },
    ],
    accessCheckDueAt: now + 6 * DAY,
  };
}
