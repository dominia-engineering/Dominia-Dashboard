import { beforeEach, expect, it, vi } from 'vitest';
import * as api from './api';

const server = vi.fn<typeof fetch>();
beforeEach(() => {
  server.mockReset();
  vi.stubGlobal('fetch', server);
});

const code = { kind: 'code', value: '123456' } as const;
const link = { pendingId: 'p', step: 'link', qrCode: 'data:image/png,', setupKey: 'KEY' };
const invite = { kind: 'join', role: 'Viewer', email: 'a@b.c', expiresAt: 1 };
const session = { state: 'signed-out', reason: null };

it.each<[string, () => Promise<unknown>, string, object | null, unknown, unknown]>([
  ['getSession', api.getSession, 'GET /session', null, session, session],
  ['keepSessionActive', api.keepSessionActive, 'POST /keep-active', {}, undefined, undefined],
  ['signOut', api.signOut, 'POST /sign-out', {}, undefined, undefined],
  ['confirmCode', () => api.confirmCode(code), 'POST /confirm-code', { proof: code }, undefined, undefined],
  ['signIn', () => api.signIn('a@b.c', 'pw'), 'POST /sign-in', { email: 'a@b.c', password: 'pw' }, link, link],
  ['finishSignIn', () => api.finishSignIn('p', code), 'POST /verify-code', { pendingId: 'p', proof: code }, { next: null }, null],
  ['finishSignIn with a recovery code', () => api.finishSignIn('p', code), 'POST /verify-code', { pendingId: 'p', proof: code }, { next: link }, link],
  ['openInvite', () => api.openInvite('t'), 'POST /open-invite', { token: 't' }, invite, invite],
  ['acceptInvite', () => api.acceptInvite('t', 'pw'), 'POST /accept-invite', { token: 't', password: 'pw' }, link, link],
  ['linkAuthenticator', () => api.linkAuthenticator('p', '123456'), 'POST /link-authenticator', { pendingId: 'p', code: '123456' }, { recoveryCodes: ['A'] }, ['A']],
  ['finishLinking', () => api.finishLinking('p'), 'POST /finish-linking', { pendingId: 'p' }, { next: null }, undefined],
])('%s', async (_, call, address, body, answer, result) => {
  server.mockImplementation(async () => (answer === undefined ? new Response(null, { status: 204 }) : Response.json(answer)));
  expect(await call()).toEqual(result);
  const [url, init] = server.mock.calls[0] ?? [];
  expect(`${init?.method} ${String(url)}`).toBe(address.replace(' ', ' /admin/auth'));
  expect(init?.body ? JSON.parse(String(init.body)) : null).toEqual(body);
});
