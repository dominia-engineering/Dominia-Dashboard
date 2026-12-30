import { beforeEach, expect, it, vi } from 'vitest';
import * as api from './api';

const server = vi.fn<typeof fetch>();
beforeEach(() => {
  server.mockReset();
  vi.stubGlobal('fetch', server);
});

it.each<[string, () => Promise<unknown>, string, object | null, unknown, unknown]>([
  ['listRequests', api.listRequests, 'GET /admin/approvals', null, [], []],
  ['approve', () => api.approve('r1'), 'POST /admin/approvals/r1/approve', {}, {}, undefined],
  ['decline', () => api.decline('r1'), 'POST /admin/approvals/r1/decline', {}, {}, undefined],
  ['withdraw', () => api.withdraw('r1'), 'POST /admin/approvals/r1/withdraw', {}, {}, undefined],
  ['askToUndo', () => api.askToUndo('r1', 'Why'), 'POST /admin/approvals/r1/undo', { reason: 'Why' }, {}, undefined],
  ['sendEmail, sent', () => api.sendEmail('r1'), 'POST /admin/approvals/r1/send-email', {}, { linkEmail: 'sent' }, true],
  ['sendEmail, not sent', () => api.sendEmail('r1'), 'POST /admin/approvals/r1/send-email', {}, { linkEmail: 'not-sent' }, false],
  ['an id cannot reach another address', () => api.approve('../team'), 'POST /admin/approvals/..%2Fteam/approve', {}, {}, undefined],
])('%s', async (_, call, address, body, answer, result) => {
  server.mockImplementation(async () => Response.json(answer));
  expect(await call()).toEqual(result);
  const [url, init] = server.mock.calls[0] ?? [];
  expect(`${init?.method} ${String(url)}`).toBe(address);
  expect(init?.body ? JSON.parse(String(init.body)) : null).toEqual(body);
});
