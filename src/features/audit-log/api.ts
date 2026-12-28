/** Every Audit log call to the backend. Reading is all there is: entries cannot be changed. */
import * as backend from '../../sample-backend';
import type { AuditEntry } from './types';

export const listEntries = (): Promise<readonly AuditEntry[]> => backend.listAuditEntries();
export const onNewEntry = (listener: () => void): (() => void) => backend.subscribe(listener);
