import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LIMITS } from '../shared/limits';
import * as backend from './index';
import { resetSampleData, read, sessionCookie, update } from './store';
import { signInAs, waitingRequest } from './testing';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const NOON = new Date(2026, 11, 28, 12, 0, 0).getTime();
const CODE = { kind: 'code', value: '417205' } as const;
const PASSWORD = 'field-desk-2026';

const refusal = (code: string) => expect.objectContaining({ name: 'ApiError', code });
const later = (ms: number) => vi.setSystemTime(Date.now() + ms);
const personById = (id: string) => read().people.find((person) => person.id === id);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOON });
  resetSampleData();
});

async function signInWithPassword(email: string, password = PASSWORD) {
  const next = await backend.signIn(email, password);
  await backend.finishSignIn(next.pendingId, CODE);
}

describe('limits', () => {
  it('match the design plan', () => {
    expect(LIMITS).toMatchObject({
      inviteLifetimeMs: 24 * HOUR,
      idleMs: 30 * MINUTE,
      sessionMs: 12 * HOUR,
      idleWarningMs: 2 * MINUTE,
      freshCodeMs: 10 * MINUTE,
      maxFailedTries: 5,
      pauseMs: 15 * MINUTE,
    });
  });
});

describe('signing in', () => {
  it.each(['mira', 'tomas', 'jon'])('works for the sample login %s', async (name) => {
    await signInWithPassword(`${name}@example.com`);
    expect(await backend.getSession()).toMatchObject({ state: 'signed-in', person: { id: name } });
  });

  it('gives the same answer for a wrong password, an unknown email and an account without a login', async () => {
    for (const [email, password] of [
      ['mira@example.com', 'wrong'],
      ['nobody@example.com', PASSWORD],
      ['lena@example.com', PASSWORD],
    ] as const) {
      await expect(backend.signIn(email, password)).rejects.toEqual(refusal('no-match'));
    }
  });

  it('pauses after 5 wrong passwords, for 15 minutes', async () => {
    for (let i = 0; i < 4; i++) {
      await expect(backend.signIn('mira@example.com', 'wrong')).rejects.toEqual(refusal('no-match'));
    }
    await expect(backend.signIn('MIRA@example.com ', 'wrong')).rejects.toMatchObject({
      code: 'paused',
      retryAt: NOON + 15 * MINUTE,
    });

    later(15 * MINUTE - 1);
    await expect(backend.signIn('mira@example.com', PASSWORD)).rejects.toEqual(refusal('paused'));
    await expect(signInWithPassword('tomas@example.com')).resolves.toBeUndefined();

    later(1);
    await expect(signInWithPassword('mira@example.com')).resolves.toBeUndefined();
  });

  it('counts codes apart from passwords: 5 wrong ones pause them for 15 minutes', async () => {
    const next = await backend.signIn('mira@example.com', PASSWORD);
    for (let i = 0; i < 5; i++) await backend.signIn('mira@example.com', 'wrong').catch(() => undefined);
    const wrong = { kind: 'code', value: '000000' } as const;
    for (let i = 0; i < 4; i++) await expect(backend.finishSignIn(next.pendingId, wrong)).rejects.toEqual(refusal('no-match'));
    await expect(backend.finishSignIn(next.pendingId, wrong)).rejects.toMatchObject({ code: 'paused', retryAt: NOON + 15 * MINUTE });

    later(15 * MINUTE - 1);
    await expect(backend.finishSignIn(next.pendingId, CODE)).rejects.toEqual(refusal('paused'));
    later(1);
    await expect(backend.finishSignIn(next.pendingId, CODE)).resolves.toBeNull();
    expect(read().tries).toEqual({});
  });

  it('pauses an email with no account too, so the pause gives nothing away', async () => {
    for (let i = 0; i < 4; i++) await backend.signIn('nobody@example.com', 'x').catch(() => undefined);
    await expect(backend.signIn('nobody@example.com', 'x')).rejects.toEqual(refusal('paused'));
  });

  it('accepts each recovery code once, and signs in only after a new phone is linked', async () => {
    const proof = { kind: 'recovery', value: 'mira 1111' } as const;
    const first = await backend.signIn('mira@example.com', PASSWORD);
    const link = await backend.finishSignIn(first.pendingId, proof);
    if (link?.step !== 'link') throw new Error('A recovery code must lead to linking a new phone.');
    expect(await backend.getSession()).toMatchObject({ state: 'signed-out' });
    await expect(backend.finishLinking(link.pendingId)).rejects.toEqual(refusal('conflict'));

    const codes = await backend.linkAuthenticator(link.pendingId, CODE.value);
    expect(personById('mira')?.recoveryCodes).toEqual(codes);
    await backend.finishLinking(link.pendingId);
    expect(await backend.getSession()).toMatchObject({ state: 'signed-in', person: { id: 'mira' } });
    expect(personById('mira')?.signIns[0]?.method).toBe('Recovery code');
    const second = await backend.signIn('mira@example.com', PASSWORD);
    await expect(backend.finishSignIn(second.pendingId, proof)).rejects.toEqual(refusal('no-match'));
  });
});

describe('confirming a recovery code in the middle of an action', () => {
  it('does not ask for a new phone', async () => {
    signInAs('mira');
    await expect(backend.confirmCode({ kind: 'recovery', value: 'MIRA-1111' })).resolves.toBeUndefined();
    expect(await backend.getSession()).toMatchObject({ state: 'signed-in' });
    expect(personById('mira')?.recoveryCodes).toEqual(['MIRA-2222']);
  });
});

describe('session limits', () => {
  it('ends after 30 minutes without activity, not before', async () => {
    signInAs('mira');
    later(30 * MINUTE - 1);
    expect(await backend.getSession()).toMatchObject({ state: 'signed-in' });
    later(1);
    expect(await backend.getSession()).toEqual({ state: 'signed-out', reason: 'idle' });
    await expect(backend.listTeam()).rejects.toEqual(refusal('signed-out'));
  });

  it('cannot be brought back once it is over', async () => {
    signInAs('mira');
    later(30 * MINUTE);
    await backend.keepSessionActive();
    expect(await backend.getSession()).toEqual({ state: 'signed-out', reason: 'idle' });
  });

  it('ends after 12 hours even with constant activity', async () => {
    signInAs('mira');
    for (let passed = 0; passed < 12 * HOUR - 20 * MINUTE; passed += 20 * MINUTE) {
      later(20 * MINUTE);
      await backend.keepSessionActive();
    }
    later(20 * MINUTE - 1);
    expect(await backend.getSession()).toMatchObject({ state: 'signed-in' });
    later(1);
    expect(await backend.getSession()).toEqual({ state: 'signed-out', reason: 'time-limit' });
  });
});

describe('invites', () => {
  async function approvedInvite() {
    signInAs('mira');
    await backend.requestTeamChange({ action: 'invite', name: 'Omar', email: 'Omar@Example.com', role: 'Viewer', reason: 'New analyst' });
    signInAs('tomas');
    await backend.approveRequest(waitingRequest('Omar').id);
    const invite = read().invites[0];
    if (!invite) throw new Error('No invite was made.');
    return invite.token;
  }

  it('last 24 hours from approval', async () => {
    const token = await approvedInvite();
    later(24 * HOUR - 1);
    expect(await backend.openInvite(token)).toMatchObject({ role: 'Viewer', email: 'omar@example.com' });
    later(1);
    await expect(backend.openInvite(token)).rejects.toEqual(refusal('invite-expired'));
    await expect(backend.acceptInvite(token, 'a long password')).rejects.toEqual(refusal('invite-expired'));
  });

  it('let the person join, give recovery codes once, and then stop working', async () => {
    const token = await approvedInvite();
    const { pendingId } = await backend.acceptInvite(token, 'a long password');
    await expect(backend.signIn('omar@example.com', 'a long password')).rejects.toEqual(refusal('no-match'));
    const codes = await backend.linkAuthenticator(pendingId, CODE.value);
    expect(new Set(codes).size).toBe(8);
    await expect(backend.linkAuthenticator(pendingId, CODE.value)).rejects.toEqual(refusal('conflict'));
    await backend.finishLinking(pendingId);
    expect(await backend.getSession()).toMatchObject({ state: 'signed-in', person: { name: 'Omar', role: 'Viewer' } });
    await expect(backend.openInvite(token)).rejects.toEqual(refusal('invite-used'));
  });

  it('refuse a short password and never store a typed one as plain text', async () => {
    const token = await approvedInvite();
    await expect(backend.acceptInvite(token, '12345678901')).rejects.toEqual(refusal('invalid'));
    await backend.acceptInvite(token, 'a long password');
    expect(JSON.stringify(window.localStorage)).not.toContain('a long password');
  });

  it('can be sent again after they run out, and the old link stays dead', async () => {
    const token = await approvedInvite();
    later(25 * HOUR);
    expect(await approvedInviteStatus()).toBe('Invite expired');
    await backend.requestTeamChange({ action: 'invite', name: 'Omar', email: 'omar@example.com', role: 'Viewer', reason: 'Again' });
    signInAs('mira');
    await backend.approveRequest(waitingRequest('Omar').id);
    expect(await approvedInviteStatus()).toBe('Invite sent');
    await expect(backend.openInvite(token)).rejects.toEqual(refusal('invite-expired'));
  });

  async function approvedInviteStatus() {
    signInAs('tomas');
    const matches = (await backend.listTeam()).staff.filter((row) => row.name === 'Omar');
    expect(matches).toHaveLength(1);
    return matches[0]?.status;
  }
});

/** Mira asks and Tomas approves. Tomas stays signed in. */
async function approved(change: backend.NewTeamRequest) {
  signInAs('mira');
  const { id } = await backend.requestTeamChange(change);
  signInAs('tomas');
  return backend.approveRequest(id);
}

const latestAudit = () => read().audit.at(-1);

describe('at least two active Owners', () => {
  const removeTomas = { action: 'remove-access', personId: 'tomas', reason: 'Leaving' } as const;
  const demoteTomas = { action: 'change-role', personId: 'tomas', role: 'Viewer', reason: 'Moving' } as const;
  const setPerson = (id: string, change: object) =>
    update((data) => void Object.assign(data.people.find((person) => person.id === id) ?? {}, change));

  it.each([removeTomas, demoteTomas])('refuses to send $action when it would leave one', async (change) => {
    signInAs('mira');
    await expect(backend.requestTeamChange(change)).rejects.toMatchObject({
      code: 'conflict',
      message: expect.stringContaining('At least two active Owners must remain'),
    });
    expect(read().requests).toHaveLength(1);
    expect(read().audit).toHaveLength(1);
  });

  it.each([removeTomas, demoteTomas])('allows $action with a third Owner, but checks again at approval', async (change) => {
    setPerson('jon', { role: 'Owner' });
    // Asked by Tomas, because he may not decide it himself.
    signInAs('tomas');
    const { id } = await backend.requestTeamChange(change);
    setPerson('jon', { role: 'Operations' });
    signInAs('mira');
    await expect(backend.approveRequest(id)).rejects.toEqual(refusal('conflict'));
    expect(personById('tomas')).toMatchObject({ state: 'active', role: 'Owner' });
    expect(waitingRequest('Tomas').id).toBe(id);
    expect(latestAudit()?.what).toMatch(/^Asked/);

    setPerson('jon', { role: 'Owner' });
    await expect(backend.approveRequest(id)).resolves.toMatchObject({ status: 'approved' });
  });

  it.each([
    ['only invited', { role: 'Owner', state: 'invited' }],
    ['waiting to set up sign-in again', { role: 'Owner', authenticatorLinked: false }],
  ])('does not count an Owner who is %s', async (_, state) => {
    setPerson('jon', state);
    signInAs('mira');
    await expect(backend.requestTeamChange(removeTomas)).rejects.toEqual(refusal('conflict'));
  });

  it('still allows removing someone who is not an Owner, or an Owner who has not joined', async () => {
    setPerson('nia', { role: 'Owner', state: 'invited' });
    signInAs('mira');
    await expect(backend.requestTeamChange({ action: 'remove-access', personId: 'jon', reason: 'Left' })).resolves.toBeDefined();
    await expect(backend.requestTeamChange({ action: 'remove-access', personId: 'nia', reason: 'Mistake' })).resolves.toBeDefined();
  });
});

describe('a removal while another request waits', () => {
  const removeLena = { action: 'remove-access', personId: 'lena', reason: 'Left the team' } as const;

  it('cancels the other request only when the removal is approved, and records it', async () => {
    signInAs('mira');
    const removal = await backend.requestTeamChange(removeLena);
    await expect(backend.requestTeamChange(removeLena)).rejects.toEqual(refusal('conflict'));
    expect(waitingRequest('Lena', 'reset-sign-in').status).toBe('waiting');
    expect((await backend.getPerson('lena')).waiting.map((request) => request.isRemoval)).toEqual([false, true]);

    signInAs('tomas');
    await backend.approveRequest(removal.id);
    const reset = (await backend.listRequests()).find((request) => request.id === 'request-lena-reset');
    expect(reset).toMatchObject({ status: 'cancelled', decidedBy: 'Tomas', isCurrent: false, undo: null });
    const entries = (await backend.listAuditEntries()).map(({ who, what, reason }) => ({ who, what, reason }));
    expect(entries).toContainEqual({
      who: 'Tomas',
      what: 'Cancelled: Reset two-step sign-in for Lena',
      reason: 'Access for Lena was removed',
    });
    await expect(backend.approveRequest('request-lena-reset')).rejects.toEqual(refusal('conflict'));
  });

  it('leaves the other request waiting when the removal is declined', async () => {
    signInAs('mira');
    const removal = await backend.requestTeamChange(removeLena);
    signInAs('tomas');
    await backend.declineRequest(removal.id);
    expect(waitingRequest('Lena').action).toBe('reset-sign-in');
  });

  it('keeps the old value of the removal true when the role changes first', async () => {
    signInAs('mira');
    const change = await backend.requestTeamChange({ action: 'change-role', personId: 'ravi', role: 'Viewer', reason: 'Moving' });
    const removal = await backend.requestTeamChange({ action: 'remove-access', personId: 'ravi', reason: 'Left' });
    signInAs('tomas');
    await backend.approveRequest(change.id);
    await backend.approveRequest(removal.id);
    expect(latestAudit()).toMatchObject({ what: 'Approved: Remove access for Ravi', oldValue: 'Viewer', newValue: 'No access' });
  });

  it('follows a person who is invited again', async () => {
    const invite = { action: 'invite', name: 'Omar', email: 'omar@example.com', role: 'Viewer', reason: 'New' } as const;
    await approved(invite);
    later(25 * HOUR);
    signInAs('mira');
    const again = await backend.requestTeamChange({ ...invite, role: 'Support' });
    const omar = read().people.find((person) => person.name === 'Omar')?.id ?? '';
    const removal = await backend.requestTeamChange({ action: 'remove-access', personId: omar, reason: 'Mistake' });
    signInAs('tomas');
    await backend.approveRequest(again.id);
    await backend.approveRequest(removal.id);
    expect(read().people.filter((person) => person.name === 'Omar').map((person) => person.state)).toEqual(['removed', 'removed']);
    expect(read().invites).toEqual([]);
  });
});

describe('withdrawing', () => {
  it('is for your own request, and is recorded as withdrawn, not declined', async () => {
    signInAs('mira');
    const { id } = await backend.requestTeamChange({ action: 'remove-access', personId: 'nia', reason: 'Left' });
    await expect(backend.declineRequest(id)).rejects.toEqual(refusal('not-allowed'));
    signInAs('tomas');
    await expect(backend.withdrawRequest(id)).rejects.toEqual(refusal('not-allowed'));
    signInAs('mira');
    await expect(backend.withdrawRequest(id)).resolves.toMatchObject({ status: 'withdrawn' });
    expect(latestAudit()).toMatchObject({ who: 'Mira', what: 'Withdrew: Remove access for Nia', oldValue: 'Viewer', newValue: 'No access' });
    expect(personById('nia')?.state).toBe('active');
    signInAs('tomas');
    await expect(backend.approveRequest(id)).rejects.toEqual(refusal('conflict'));
  });
});

describe('undo', () => {
  const change = { action: 'change-role', personId: 'jon', role: 'Support', reason: 'Moving' } as const;
  const viewOf = async (id: string) => (await backend.listRequests()).find((request) => request.id === id);

  it('asks for the old role in a new request that needs a second Owner', async () => {
    const original = await approved(change);
    expect((await viewOf(original.id))?.undo).toBe('possible');
    const undo = await backend.requestUndo(original.id, 'Jon is needed back');
    expect(undo).toMatchObject({ title: 'Change Jon back to Operations', oldValue: 'Support', newValue: 'Operations', undoes: original.id, status: 'waiting' });
    expect(latestAudit()).toMatchObject({
      who: 'Tomas',
      what: 'Asked to undo: Change Jon from Operations to Support',
      oldValue: 'Support',
      newValue: 'Operations',
      reason: 'Jon is needed back',
    });
    expect(personById('jon')?.role).toBe('Support');
    expect((await viewOf(original.id))?.undo).toBe('blocked');
    await expect(backend.approveRequest(undo.id)).rejects.toEqual(refusal('not-allowed'));

    signInAs('mira');
    await backend.approveRequest(undo.id);
    expect(personById('jon')?.role).toBe('Operations');
    expect(await viewOf(original.id)).toMatchObject({ isCurrent: false, undo: null });
  });

  it('is refused for a value that is no longer current, a declined change and anything but a role', async () => {
    const original = await approved(change);
    await approved({ ...change, role: 'Viewer' });
    const reset = await approved({ action: 'reset-sign-in', personId: 'jon', reason: 'New phone' });
    const removal = await approved({ action: 'remove-access', personId: 'nia', reason: 'Left' });
    signInAs('mira');
    await backend.declineRequest('request-lena-reset');
    for (const id of [original.id, reset.id, removal.id, 'request-lena-reset']) {
      expect((await viewOf(id))?.undo).toBeNull();
      await expect(backend.requestUndo(id, 'Back')).rejects.toEqual(refusal('conflict'));
    }
  });

  it('needs a reason, a fresh code and an Owner', async () => {
    const { id } = await approved(change);
    await expect(backend.requestUndo(id, ' ')).rejects.toEqual(refusal('invalid'));
    later(10 * MINUTE + 1);
    await expect(backend.requestUndo(id, 'Back')).rejects.toEqual(refusal('code-needed'));
    signInAs('jon');
    await expect(backend.requestUndo(id, 'Back')).rejects.toEqual(refusal('not-allowed'));
  });
});

describe('Team requests', () => {
  const changes: [string, backend.NewTeamRequest, string, string, () => unknown, unknown, unknown][] = [
    [
      'invite',
      { action: 'invite', name: 'Omar', email: 'omar@example.com', role: 'Viewer', reason: 'Joining' },
      'No access',
      'Viewer',
      () => read().people.some((person) => person.name === 'Omar'),
      false,
      true,
    ],
    [
      'change role',
      { action: 'change-role', personId: 'jon', role: 'Support', reason: 'Moving team' },
      'Operations',
      'Support',
      () => personById('jon')?.role,
      'Operations',
      'Support',
    ],
    [
      'reset sign-in',
      { action: 'reset-sign-in', personId: 'jon', reason: 'New phone' },
      'Password set and authenticator app linked',
      'Must set a new password and link an authenticator app again',
      () => personById('jon')?.authenticatorLinked,
      true,
      false,
    ],
    [
      'remove access',
      { action: 'remove-access', personId: 'jon', reason: 'Left the team' },
      'Operations',
      'No access',
      () => personById('jon')?.state,
      'active',
      'removed',
    ],
  ];

  it.each(changes)('%s changes nothing until a second Owner approves', async (_, change, oldValue, newValue, value, before, after) => {
    signInAs('mira');
    const request = await backend.requestTeamChange(change);
    expect(request).toMatchObject({ oldValue, newValue, reason: change.reason, askedBy: 'Mira', status: 'waiting' });
    expect(value()).toBe(before);

    await expect(backend.approveRequest(request.id)).rejects.toEqual(refusal('not-allowed'));
    expect(value()).toBe(before);

    signInAs('tomas');
    await backend.approveRequest(request.id);
    expect(value()).toBe(after);
  });

  it.each(changes)('%s changes nothing when declined', async (_, change, _old, _new, value, before) => {
    signInAs('mira');
    const request = await backend.requestTeamChange(change);
    signInAs('tomas');
    await backend.declineRequest(request.id);
    expect(value()).toBe(before);
    await expect(backend.approveRequest(request.id)).rejects.toEqual(refusal('conflict'));
  });

  it.each(['jon', 'lena', 'ravi', 'asha', 'nia'])('refuses %s, who is not an Owner, everywhere', async (name) => {
    signInAs(name);
    const id = waitingRequest('Lena').id;
    const calls = [
      () => backend.listTeam(),
      () => backend.getPerson('mira'),
      () => backend.requestTeamChange({ action: 'change-role', personId: name, role: 'Owner', reason: 'Please' }),
      () => backend.approveRequest(id),
      () => backend.declineRequest(id),
      () => backend.withdrawRequest(id),
      () => backend.listAuditEntries(),
    ];
    for (const call of calls) await expect(call()).rejects.toEqual(refusal('not-allowed'));
    if (name === 'jon') await expect(backend.listTeam()).rejects.toThrow('The Operations role cannot do this.');
  });

  it('refuses everyone who is not signed in', async () => {
    sessionCookie.clear();
    await expect(backend.listTeam()).rejects.toEqual(refusal('signed-out'));
    await expect(backend.approveRequest(waitingRequest('Lena').id)).rejects.toEqual(refusal('signed-out'));
  });

  it('needs a reason, a real change and one request at a time per person, apart from a removal', async () => {
    signInAs('mira');
    const ask = backend.requestTeamChange;
    await expect(ask({ action: 'remove-access', personId: 'jon', reason: '  ' })).rejects.toEqual(refusal('invalid'));
    await expect(ask({ action: 'change-role', personId: 'jon', role: 'Operations', reason: 'x' })).rejects.toEqual(refusal('invalid'));
    await expect(ask({ action: 'change-role', personId: 'lena', role: 'Viewer', reason: 'x' })).rejects.toEqual(refusal('conflict'));
    await expect(ask({ action: 'invite', name: 'Jon', email: 'JON@example.com', role: 'Viewer', reason: 'x' })).rejects.toEqual(refusal('conflict'));
    expect(read().requests).toHaveLength(1);
    expect(read().audit).toHaveLength(1);
  });

  it('asks for the code again when it is over 10 minutes old, to send and to approve but not to decline', async () => {
    signInAs('mira');
    const change = { action: 'remove-access', personId: 'jon', reason: 'Left' } as const;
    const { id } = waitingRequest('Lena');
    later(10 * MINUTE + 1);
    await expect(backend.requestTeamChange(change)).rejects.toEqual(refusal('code-needed'));
    await expect(backend.approveRequest(id)).rejects.toEqual(refusal('code-needed'));
    await expect(backend.confirmCode({ kind: 'code', value: '111111' })).rejects.toEqual(refusal('no-match'));
    await expect(backend.requestTeamChange(change)).rejects.toEqual(refusal('code-needed'));

    await backend.confirmCode(CODE);
    later(10 * MINUTE);
    await expect(backend.requestTeamChange(change)).resolves.toMatchObject({ status: 'waiting' });
    later(1);
    await expect(backend.declineRequest(id)).resolves.toMatchObject({ status: 'declined' });
  });

  it('signs a removed person out everywhere and blocks sign-in', async () => {
    const phone = signInAs('jon');
    const laptop = signInAs('jon');
    signInAs('mira');
    const request = await backend.requestTeamChange({ action: 'remove-access', personId: 'jon', reason: 'Left' });
    signInAs('tomas');
    await backend.approveRequest(request.id);
    for (const session of [phone, laptop]) {
      sessionCookie.set(session);
      expect(await backend.getSession()).toEqual({ state: 'signed-out', reason: 'removed' });
      await expect(backend.listRequests()).rejects.toEqual(refusal('signed-out'));
    }
    // The old login is cleared, so the old password is not right any more.
    await expect(backend.signIn('jon@example.com', PASSWORD)).rejects.toEqual(refusal('no-match'));
    await expect(backend.signIn('jon@example.com', 'wrong')).rejects.toEqual(refusal('no-match'));
  });

  it('after a reset, signs the person out and clears the password, app and recovery codes', async () => {
    const halfway = await backend.signIn('jon@example.com', PASSWORD);
    const jon = signInAs('jon');
    signInAs('mira');
    const request = await backend.requestTeamChange({ action: 'reset-sign-in', personId: 'jon', reason: 'New phone' });
    signInAs('tomas');
    await backend.approveRequest(request.id);
    sessionCookie.set(jon);
    expect(await backend.getSession()).toEqual({ state: 'signed-out', reason: 'sign-in-reset' });
    await expect(backend.signIn('jon@example.com', PASSWORD)).rejects.toEqual(refusal('no-match'));
    await expect(backend.finishSignIn(halfway.pendingId, CODE)).rejects.toEqual(refusal('signed-out'));
    expect(personById('jon')).toMatchObject({ state: 'active', passwordHash: null, authenticatorLinked: false, recoveryCodes: [] });
  });

  it('stops a half-finished new phone when the sign-in is reset', async () => {
    const start = await backend.signIn('jon@example.com', PASSWORD);
    const link = await backend.finishSignIn(start.pendingId, { kind: 'recovery', value: 'JONO-1111' });
    await approved({ action: 'reset-sign-in', personId: 'jon', reason: 'Stolen laptop' });
    await expect(backend.linkAuthenticator(link?.pendingId ?? '', CODE.value)).rejects.toEqual(refusal('signed-out'));
  });

  it('gives a 24-hour link after a reset, to set a new password and link an app', async () => {
    await approved({ action: 'reset-sign-in', personId: 'jon', reason: 'Forgot the password' });
    expect((await backend.getPerson('jon')).status).toBe('Reset link sent');
    const token = read().invites[0]?.token ?? '';
    later(24 * HOUR - 1);
    expect(await backend.openInvite(token)).toMatchObject({ kind: 'reset', role: 'Operations', email: 'jon@example.com' });

    const { pendingId } = await backend.acceptInvite(token, 'a brand new password');
    // Nothing is saved until the app is linked, so the password alone opens nothing.
    await expect(backend.signIn('jon@example.com', 'a brand new password')).rejects.toEqual(refusal('no-match'));
    later(1);
    await expect(backend.openInvite(token)).rejects.toEqual(refusal('reset-expired'));
    await expect(backend.linkAuthenticator(pendingId, CODE.value)).rejects.toEqual(refusal('reset-expired'));
    signInAs('mira');
    expect((await backend.getPerson('jon')).status).toBe('Reset link expired');

    // Another reset gives a new link, and that one works.
    await approved({ action: 'reset-sign-in', personId: 'jon', reason: 'The link ran out' });
    const fresh = read().invites[0]?.token ?? '';
    expect(fresh).not.toBe(token);
    const again = await backend.acceptInvite(fresh, 'a brand new password');
    await backend.linkAuthenticator(again.pendingId, CODE.value);
    await signInWithPassword('jon@example.com', 'a brand new password');
    expect(await backend.getSession()).toMatchObject({ state: 'signed-in', person: { id: 'jon', role: 'Operations' } });
    await expect(backend.openInvite(fresh)).rejects.toEqual(refusal('invite-used'));
  });

  it('lists removals first for an Owner, and nothing for Operations', async () => {
    signInAs('mira');
    await backend.requestTeamChange({ action: 'remove-access', personId: 'nia', reason: 'Left' });
    later(MINUTE);
    await backend.requestTeamChange({ action: 'change-role', personId: 'ravi', role: 'Viewer', reason: 'Moved' });
    const list = await backend.listRequests();
    expect(list.map((request) => request.personName)).toEqual(['Nia', 'Ravi', 'Lena']);
    expect(list.map((request) => request.askedByYou)).toEqual([true, true, false]);
    signInAs('jon');
    expect(await backend.listRequests()).toEqual([]);
  });
});

describe('the audit log', () => {
  it('records every request, approval and decline with old and new values', async () => {
    signInAs('mira');
    const first = await backend.requestTeamChange({ action: 'change-role', personId: 'jon', role: 'Support', reason: 'Moving' });
    const second = await backend.requestTeamChange({ action: 'remove-access', personId: 'nia', reason: 'Left' });
    signInAs('tomas');
    await backend.approveRequest(first.id);
    await backend.declineRequest(second.id);
    const [declined, approved, askedRemoval, askedRole] = await backend.listAuditEntries();
    expect(askedRole).toMatchObject({ who: 'Mira', what: 'Asked: Change Jon from Operations to Support', oldValue: 'Operations', newValue: 'Support', reason: 'Moving' });
    expect(askedRemoval).toMatchObject({ who: 'Mira', what: 'Asked: Remove access for Nia', oldValue: 'Viewer', newValue: 'No access' });
    expect(approved).toMatchObject({ who: 'Tomas', what: 'Approved: Change Jon from Operations to Support', oldValue: 'Operations', newValue: 'Support' });
    expect(declined).toMatchObject({ who: 'Tomas', what: 'Declined: Remove access for Nia', oldValue: 'Viewer', newValue: 'No access' });
  });

  it('cannot be edited or shortened, and a refused write saves nothing', () => {
    const before = window.localStorage.getItem('dominia-dashboard.sample-data');
    expect(() => update((data) => void data.audit.pop())).toThrow('cannot be edited or deleted');
    expect(() =>
      update((data) => {
        data.audit = data.audit.map((entry) => ({ ...entry, reason: 'Changed' }));
      }),
    ).toThrow('cannot be edited or deleted');
    expect(window.localStorage.getItem('dominia-dashboard.sample-data')).toBe(before);
  });
});

describe('the same rules as the real backend after the security review', () => {
  const removeJon = { action: 'remove-access', personId: 'jon', reason: 'Left' } as const;
  const makeOwner = (id: string) => update((data) => data.people.forEach((person) => person.id === id && (person.role = 'Owner')));
  const what = () => read().audit.map((entry) => entry.what);
  const wrong = { kind: 'code', value: '000000' } as const;

  it('S2: counts confirm-code apart from sign-in', async () => {
    signInAs('tomas');
    for (let i = 0; i < 5; i++) await backend.signIn('tomas@example.com', 'wrong').catch(() => undefined);
    await expect(backend.confirmCode(CODE)).resolves.toBeUndefined();
    await expect(backend.signIn('tomas@example.com', PASSWORD)).rejects.toEqual(refusal('paused'));
    for (let i = 0; i < 4; i++) await expect(backend.confirmCode(wrong)).rejects.toEqual(refusal('no-match'));
    await expect(backend.confirmCode(wrong)).rejects.toEqual(refusal('paused'));
  });

  it.each([removeJon, { ...removeJon, action: 'change-role', role: 'Viewer' }] as const)('S8: refuses to let an Owner decide their own $action', async (change) => {
    makeOwner('jon');
    signInAs('mira');
    const { id } = await backend.requestTeamChange(change);
    signInAs('jon');
    expect((await backend.listRequests()).map((request) => request.aboutYou)).toEqual([true, false]);
    await expect(backend.declineRequest(id)).rejects.toEqual(refusal('not-allowed'));
    await expect(backend.approveRequest(id)).rejects.toEqual(refusal('not-allowed'));
    signInAs('tomas');
    await expect(backend.declineRequest(id)).resolves.toMatchObject({ status: 'declined', aboutYou: false });
  });

  it('S8: covers an undo of a role change, but not a reset', async () => {
    signInAs('mira');
    const original = await backend.requestTeamChange({ action: 'change-role', personId: 'jon', role: 'Owner', reason: 'x' });
    signInAs('tomas');
    await backend.approveRequest(original.id);
    const undo = await backend.requestUndo(original.id, 'Mistake');
    signInAs('jon');
    await expect(backend.declineRequest(undo.id)).rejects.toEqual(refusal('not-allowed'));
    signInAs('mira');
    await backend.declineRequest(undo.id);
    const reset = await backend.requestTeamChange({ action: 'reset-sign-in', personId: 'jon', reason: 'x' });
    signInAs('jon');
    await expect(backend.declineRequest(reset.id)).resolves.toMatchObject({ status: 'declined' });
  });

  it('S3: says when a reset leaves fewer than two Owners who can sign in', async () => {
    signInAs('mira');
    expect(await backend.getPerson('tomas')).toMatchObject({ resetLeavesTooFewOwners: true });
    expect(await backend.getPerson('jon')).toMatchObject({ resetLeavesTooFewOwners: false });
    const asked = await backend.requestTeamChange({ action: 'reset-sign-in', personId: 'tomas', reason: 'x' });
    expect(asked.leavesTooFewOwners).toBe(true);
    makeOwner('jon');
    expect((await backend.listRequests()).map((request) => request.leavesTooFewOwners)).toEqual([false, false]);
  });

  it('S4: sending the email again ends what was started with the old link', async () => {
    const { id } = await approved({ action: 'reset-sign-in', personId: 'jon', reason: 'x' });
    const { pendingId } = await backend.acceptInvite(read().invites[0]?.token ?? '', 'the password of a thief');
    await backend.sendEmail(id);
    await expect(backend.linkAuthenticator(pendingId, CODE.value)).rejects.toEqual(refusal('signed-out'));
  });

  it('S6: a recovery code at sign-in ends the other sessions, and is written down with the new app', async () => {
    const laptop = signInAs('mira');
    const first = await backend.signIn('mira@example.com', PASSWORD);
    const link = await backend.finishSignIn(first.pendingId, { kind: 'recovery', value: 'MIRA-1111' });
    sessionCookie.set(laptop);
    expect(await backend.getSession()).toEqual({ state: 'signed-out', reason: 'sign-in-reset' });
    await backend.linkAuthenticator(link?.pendingId ?? '', CODE.value);
    expect(what().slice(-2)).toEqual(['Used a recovery code to sign in', 'Linked a new authenticator app']);
  });

  it('S6: writes one entry for a pause, and none for an email that is not staff', async () => {
    for (const email of ['jon@example.com', 'nobody@example.com']) {
      for (let i = 0; i < 7; i++) await backend.signIn(email, 'wrong').catch(() => undefined);
    }
    expect(what().slice(1)).toEqual(['Sign-in was paused for Jon']);
  });

  it('S7: cancels the requests of an Owner who is removed or gets another role', async () => {
    makeOwner('jon');
    for (const change of [{ ...removeJon, action: 'change-role', role: 'Viewer' }, removeJon] as const) {
      makeOwner('jon');
      signInAs('jon');
      const theirs = await backend.requestTeamChange({ action: 'remove-access', personId: 'nia', reason: 'x' });
      await approved(change);
      expect((await backend.listRequests()).find(({ id }) => id === theirs.id)).toMatchObject({ status: 'cancelled', decidedBy: 'Tomas' });
    }
  });

  it('S7: refuses to approve a request of someone who is no longer an Owner', async () => {
    makeOwner('jon');
    signInAs('jon');
    const { id } = await backend.requestTeamChange({ action: 'remove-access', personId: 'nia', reason: 'x' });
    update((data) => data.people.forEach((person) => person.id === 'jon' && (person.role = 'Viewer')));
    signInAs('mira');
    await expect(backend.approveRequest(id)).rejects.toMatchObject({ code: 'conflict', message: expect.stringContaining('no longer an Owner') });
  });

  describe.each(['remove-access', 'change-role'] as const)('R2: an approval that would cancel a waiting %s of the approver', (aboutTomas) => {
    it.each(['remove-access', 'change-role'] as const)('is refused for them, not for another Owner: %s of the asker', async (aboutJon) => {
      const change = (action: typeof aboutJon, personId: string) =>
        action === 'change-role' ? { action, personId, role: 'Viewer' as const, reason: 'x' } : { action, personId, reason: 'x' };
      const askBoth = async () => {
        for (const id of ['jon', 'ravi']) makeOwner(id);
        signInAs('jon');
        const theirs = await backend.requestTeamChange(change(aboutTomas, 'tomas'));
        signInAs('mira');
        return { theirs, other: await backend.requestTeamChange(change(aboutJon, 'jon')) };
      };
      const { theirs, other } = await askBoth();

      signInAs('tomas');
      const { requests, audit, people } = read();
      await expect(backend.approveRequest(other.id)).rejects.toMatchObject({
        code: 'not-allowed',
        message: expect.stringContaining('cancel a request about you'),
      });
      expect(read()).toMatchObject({ requests, audit, people });

      // Once the request about them is decided, they may approve.
      signInAs('ravi');
      await backend.declineRequest(theirs.id);
      signInAs('tomas');
      await expect(backend.approveRequest(other.id)).resolves.toMatchObject({ status: 'approved' });

      resetSampleData();
      const again = await askBoth();
      signInAs('ravi');
      await expect(backend.approveRequest(again.other.id)).resolves.toMatchObject({ status: 'approved' });
      expect(read().requests.find(({ id }) => id === again.theirs.id)).toMatchObject({ status: 'cancelled' });
    });
  });

  it('S9: the 10 minutes start when the code was entered, not at the end of linking', async () => {
    const first = await backend.signIn('mira@example.com', PASSWORD);
    const link = await backend.finishSignIn(first.pendingId, { kind: 'recovery', value: 'MIRA-1111' });
    await backend.linkAuthenticator(link?.pendingId ?? '', CODE.value);
    later(9 * MINUTE);
    await backend.finishLinking(link?.pendingId ?? '');
    later(MINUTE + 1);
    await expect(backend.requestTeamChange(removeJon)).rejects.toEqual(refusal('code-needed'));
  });
});

describe('sample data', () => {
  it('survives a reload and goes back to the start on reset', async () => {
    signInAs('mira');
    await backend.requestTeamChange({ action: 'remove-access', personId: 'nia', reason: 'Left' });
    vi.resetModules();
    const afterReload = await import('./index');
    expect((await afterReload.listRequests()).map((request) => request.personName)).toContain('Nia');
    resetSampleData();
    expect(read().requests.map((request) => request.personName)).toEqual(['Lena']);
    expect(await backend.getSession()).toEqual({ state: 'signed-out', reason: null });
  });
});
