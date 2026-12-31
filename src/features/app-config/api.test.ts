import { expect, it, vi } from 'vitest';
import * as api from './api';

it.each<[string, () => Promise<unknown>, string]>([
  ['getAppConfig', api.getAppConfig, '/admin/app-config'],
  ['listHistory', () => api.listHistory('features.chat'), '/admin/app-config/features.chat/history'],
  ['searchTerritories', () => api.searchTerritories('Old & new?'), '/admin/territories?search=Old%20%26%20new%3F'],
  ['a key cannot reach another address', () => api.listHistory('../team'), '/admin/app-config/..%2Fteam/history'],
])('%s only reads', async (_, call, address) => {
  const server = vi.fn<typeof fetch>(async () => Response.json([]));
  vi.stubGlobal('fetch', server);
  expect(await call()).toEqual([]);
  expect(server).toHaveBeenCalledExactlyOnceWith(address, expect.objectContaining({ method: 'GET' }));
});

it.each([
  ['t1', '/admin/territories/t1/rename'],
  ['../team', '/admin/territories/..%2Fteam/rename'],
])('askForName sends the name and the reason for %s, and to no other address', async (id, address) => {
  const answer = { oldValue: 'Old Harbour', newValue: 'New Harbour' };
  const server = vi.fn<typeof fetch>(async () => Response.json(answer));
  vi.stubGlobal('fetch', server);
  expect(await api.askForName(id, 'New Harbour', 'Misspelled')).toEqual(answer);
  expect(server).toHaveBeenCalledExactlyOnceWith(address, expect.objectContaining({ method: 'POST' }));
  expect(JSON.parse(String(server.mock.calls[0]?.[1]?.body))).toEqual({ name: 'New Harbour', reason: 'Misspelled' });
});
