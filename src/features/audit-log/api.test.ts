import { expect, it, vi } from 'vitest';
import * as api from './api';

it('only reads', async () => {
  const server = vi.fn<typeof fetch>(async () => Response.json([]));
  vi.stubGlobal('fetch', server);
  expect(await api.listEntries()).toEqual([]);
  expect(server).toHaveBeenCalledExactlyOnceWith('/admin/audit-log', expect.objectContaining({ method: 'GET' }));
});

it('asks for entries older than one it has', async () => {
  const server = vi.fn<typeof fetch>(async () => Response.json([]));
  vi.stubGlobal('fetch', server);
  await api.listEntries('123');
  expect(server).toHaveBeenCalledExactlyOnceWith('/admin/audit-log?before=123', expect.objectContaining({ method: 'GET' }));
});
