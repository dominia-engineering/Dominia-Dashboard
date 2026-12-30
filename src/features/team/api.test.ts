import { beforeEach, expect, it, vi } from 'vitest';
import * as api from './api';
import type { TeamChange } from './types';

const server = vi.fn<typeof fetch>();
beforeEach(() => {
  server.mockReset();
  vi.stubGlobal('fetch', server);
});

const team = { staff: [], accessCheckDueAt: 1 };
const invite: TeamChange = { action: 'invite', name: 'Omar', email: 'a@b.c', role: 'Viewer', reason: 'New' };

it.each<[string, () => Promise<unknown>, string, object | null, unknown, unknown]>([
  ['listTeam', api.listTeam, 'GET /admin/team', null, team, team],
  ['getPerson', () => api.getPerson('p1'), 'GET /admin/team/p1', null, { id: 'p1' }, { id: 'p1' }],
  ['an id cannot reach another address', () => api.getPerson('../auth/session'), 'GET /admin/team/..%2Fauth%2Fsession', null, {}, {}],
  ['sendForApproval', () => api.sendForApproval(invite), 'POST /admin/team/requests', invite, {}, undefined],
])('%s', async (_, call, address, body, answer, result) => {
  server.mockImplementation(async () => Response.json(answer));
  expect(await call()).toEqual(result);
  const [url, init] = server.mock.calls[0] ?? [];
  expect(`${init?.method} ${String(url)}`).toBe(address);
  expect(init?.body ? JSON.parse(String(init.body)) : null).toEqual(body);
});
