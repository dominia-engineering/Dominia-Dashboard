import { expect, it, vi } from 'vitest';
import * as api from './api';

it.each<[string, () => Promise<unknown>, string]>([
  ['getAppConfig', api.getAppConfig, '/admin/app-config'],
  ['listHistory', () => api.listHistory('features.chat'), '/admin/app-config/features.chat/history'],
  ['a key cannot reach another address', () => api.listHistory('../team'), '/admin/app-config/..%2Fteam/history'],
])('%s only reads', async (_, call, address) => {
  const server = vi.fn<typeof fetch>(async () => Response.json([]));
  vi.stubGlobal('fetch', server);
  expect(await call()).toEqual([]);
  expect(server).toHaveBeenCalledExactlyOnceWith(address, expect.objectContaining({ method: 'GET' }));
});
