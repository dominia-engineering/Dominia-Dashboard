/** Every Audit log call to the backend. Reading is all there is: entries cannot be changed. */
import { get, onRefresh } from '../../shared/api-client';
import type { AuditEntry } from './types';

/** The backend sends at most this many, the newest first. */
export const MOST_ENTRIES = 500;

export const listEntries = (): Promise<readonly AuditEntry[]> => get('/audit-log');
export const onNewEntry = onRefresh;
