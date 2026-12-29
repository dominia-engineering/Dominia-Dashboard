import { LIMITS } from '../shared/limits';
import type { SampleData } from './types';

export const SAMPLE_INVITE = 'sample-invite';

export function addSampleInvite(data: SampleData): void {
  data.people.push({
    id: 'sam',
    name: 'Sam',
    email: 'sam@example.com',
    role: 'Support',
    state: 'invited',
    passwordHash: null,
    authenticatorLinked: false,
    recoveryCodes: [],
    signIns: [],
  });
  data.invites.push({
    kind: 'join',
    token: SAMPLE_INVITE,
    personId: 'sam',
    // One hour already used, so the page reads "Invite expires in 23 hours", as in the design plan.
    expiresAt: Date.now() + LIMITS.inviteLifetimeMs - 60 * 60_000 + 1000,
    used: false,
    requestId: null,
    emailSent: true,
  });
}
