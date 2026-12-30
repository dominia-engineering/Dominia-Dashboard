/** Every Audit log call to the backend. Reading is all there is: entries cannot be changed. */
import { get, onRefresh } from '../../shared/api-client';
import type { AuditEntry } from './types';

/** The backend sends at most this many at a time, the newest first. */
export const MOST_ENTRIES = 500;

/** The newest entries, or the ones that came before the entry with this id. */
export const listEntries = (before?: string): Promise<readonly AuditEntry[]> =>
  get(before ? `/audit-log?before=${encodeURIComponent(before)}` : '/audit-log');
export const onNewEntry = onRefresh;
