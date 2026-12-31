import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LIMITS } from '../shared/limits';
import * as backend from './index';
import { read, resetSampleData } from './store';
import { saveSetting, signInAs, waitingRequest } from './testing';

/** The rules for settings and territory names, as in the real backend's docs/ADMIN_API.md. */

const refusal = (code: string) => expect.objectContaining({ name: 'ApiError', code });
const CHAT = { area: 'App config', key: 'features.chat', value: 'Off', reason: 'Spam' } as const;
const NAME = { area: 'Territory names', key: 'territory-1', value: 'New Harbour', reason: 'Misspelled' } as const;
const ask = (who: string, input: backend.NewOtherRequest = CHAT) => {
  signInAs(who);
  return backend.requestOtherChange(input);
};
const call = (method: string, path: string) =>
  fetch(`/admin${path}`, {
    method,
    credentials: 'include',
    ...(method === 'POST' && { headers: { 'content-type': 'application/json' }, body: '{}' }),
  });

const COMMON = [
  'id', 'area', 'action', 'title', 'oldValue', 'newValue', 'reason', 'undoes', 'askedBy', 'askedByRole', 'askedByYou', 'aboutYou', 'askedAt',
  'status', 'decidedBy', 'decidedAt', 'isCurrent', 'undo', 'linkEmail', 'leavesTooFewOwners',
];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 28, 12).getTime() });
  resetSampleData();
});

it.each([
  [CHAT, { title: 'Change Chat to Off', subject: 'Chat', action: 'change-setting', oldValue: 'On' }],
  [NAME, { title: 'Rename Old Harbour to New Harbour', subject: 'Old Harbour', action: 'rename-territory', oldValue: 'Old Harbour' }],
])('a request has the shared fields and a subject, and none about a person', async (input, expected) => {
  const request = await ask('jon', input);
  expect(request).toMatchObject({ ...expected, aboutYou: false, leavesTooFewOwners: false, linkEmail: null, askedByRole: 'Operations' });
  expect(Object.keys(request).sort()).toEqual([...COMMON, 'subject'].sort());
});

it('Operations sees and withdraws, but does not decide, undo or reach a Team request', async () => {
  const theirs = await ask('mira');
  const own = await ask('jon', NAME);
  expect((await backend.listRequests()).map(({ area }) => area).sort()).toEqual(['App config', 'Territory names']);
  for (const id of [theirs.id, own.id, waitingRequest('Lena').id]) {
    await expect(backend.approveRequest(id)).rejects.toEqual(refusal('not-allowed'));
    await expect(backend.declineRequest(id)).rejects.toEqual(refusal('not-allowed'));
    await expect(backend.requestUndo(id, 'x')).rejects.toEqual(refusal('not-allowed'));
  }
  await expect(backend.withdrawRequest(theirs.id)).rejects.toEqual(refusal('not-allowed'));
  await expect(backend.withdrawRequest(waitingRequest('Lena').id)).rejects.toEqual(refusal('not-allowed'));
  expect(await backend.withdrawRequest(own.id)).toMatchObject({ status: 'withdrawn' });
});

it.each(['lena', 'ravi', 'asha', 'nia'])('%s, who is neither Owner nor Operations, is refused everywhere', async (name) => {
  const { id } = await ask('jon');
  signInAs(name);
  const calls = [
    () => backend.requestOtherChange(CHAT),
    () => backend.withdrawRequest(id),
    () => backend.approveRequest(id),
    () => backend.listRequests(),
    () => backend.listSettings(),
    () => backend.listHistory('features.chat'),
  ];
  for (const attempt of calls) await expect(attempt()).rejects.toEqual(refusal('not-allowed'));
});

describe('approving', () => {
  it('needs another Owner and a recent code', async () => {
    const { id } = await ask('mira');
    await expect(backend.approveRequest(id)).rejects.toEqual(refusal('not-allowed'));
    signInAs('tomas');
    vi.setSystemTime(Date.now() + LIMITS.freshCodeMs + 1);
    await expect(backend.approveRequest(id)).rejects.toEqual(refusal('code-needed'));
    signInAs('tomas');
    expect(await backend.approveRequest(id)).toMatchObject({ status: 'approved', isCurrent: true, undo: 'possible' });
    expect(read().audit.map(({ what }) => what).slice(-2)).toEqual(['Asked: Change Chat to Off', 'Approved: Change Chat to Off']);
  });

  it('changes the name of a territory and nothing else about it', async () => {
    const before = read().territories;
    const { id } = await ask('jon', NAME);
    expect(read().territories).toEqual(before);
    signInAs('mira');
    expect(await backend.approveRequest(id)).toMatchObject({ status: 'approved', isCurrent: true, undo: 'possible' });
    expect(read().territories).toEqual([{ ...before[0], name: 'New Harbour', renamedBy: id }, ...before.slice(1)]);
  });
});

it('one request can wait for each setting', async () => {
  await ask('jon');
  await expect(ask('mira')).rejects.toEqual(refusal('conflict'));
});

it('a role that may still ask keeps its requests, and another one loses them', async () => {
  await ask('jon');
  await ask('mira', NAME);
  for (const [asker, approver, personId, role] of [['mira', 'tomas', 'jon', 'Owner'], ['mira', 'tomas', 'jon', 'Viewer']] as const) {
    signInAs(asker);
    const { id } = await backend.requestTeamChange({ action: 'change-role', personId, role, reason: 'Test' });
    signInAs(approver);
    await backend.approveRequest(id);
    expect(read().otherRequests[0]?.status).toBe(role === 'Owner' ? 'waiting' : 'cancelled');
  }
  expect(read().otherRequests[1]?.status).toBe('waiting');
});

describe('the addresses', () => {
  it('of App config answer with the fields of the real backend', async () => {
    await saveSetting('features.chat', 'Off', 'Spam');
    signInAs('jon');
    const config = await (await call('GET', '/app-config')).json();
    expect(config).toMatchObject({ overridesSet: false });
    expect(Object.keys(config.settings[1]).sort()).toEqual(
      ['key', 'group', 'name', 'description', 'value', 'source', 'version', 'changedAt', 'changedBy'].sort(),
    );
    const [entry] = await (await call('GET', '/app-config/features.chat/history')).json();
    expect(Object.keys(entry).sort()).toEqual(
      ['version', 'oldValue', 'newValue', 'reason', 'changedBy', 'changedAt', 'undoesVersion'].sort(),
    );
  });

  it('cannot ask for another value of a setting, because the real backend has no such route yet', async () => {
    signInAs('mira');
    for (const path of ['/app-config', '/app-config/requests', '/app-config/features.chat', '/approvals/requests']) {
      expect((await call('POST', path)).status).toBe(404);
    }
  });
});
