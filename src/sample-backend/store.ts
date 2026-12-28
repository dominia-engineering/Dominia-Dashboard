import { DATA_VERSION, seed } from './seed';
import type { SampleData } from './types';

/**
 * All sample data sits in localStorage, so it survives a reload and every tab shares it.
 * The session id sits in sessionStorage, which belongs to one tab: two people can be signed
 * in side by side in two tabs. It stands in for the secure cookie a real backend would set.
 */
const DATA_KEY = 'dominia-dashboard.sample-data';
const SESSION_KEY = 'dominia-dashboard.sample-session';

type Listener = () => void;
const listeners = new Set<Listener>();
let lastRevision = -1;

export function read(): SampleData {
  const raw = window.localStorage.getItem(DATA_KEY);
  if (raw) {
    try {
      const data = JSON.parse(raw) as SampleData;
      if (data.version === DATA_VERSION) return data;
    } catch {
      // Unreadable sample data is replaced with a fresh copy below.
    }
  }
  const fresh = seed(Date.now());
  window.localStorage.setItem(DATA_KEY, JSON.stringify(fresh));
  return fresh;
}

function checkAuditOnlyGrew(before: SampleData, after: SampleData): void {
  const kept = after.audit.slice(0, before.audit.length);
  if (JSON.stringify(kept) !== JSON.stringify(before.audit)) {
    throw new Error('Audit entries cannot be edited or deleted.');
  }
}

/**
 * Applies a change and saves it. If `change` throws, nothing is saved.
 * Pass `quiet` for bookkeeping no screen shows, such as the last activity time.
 */
export function update<T>(change: (data: SampleData) => T, options: { quiet?: boolean } = {}): T {
  const before = read();
  const data = structuredClone(before);
  const result = change(data);
  checkAuditOnlyGrew(before, data);
  if (!options.quiet) data.revision += 1;
  window.localStorage.setItem(DATA_KEY, JSON.stringify(data));
  if (!options.quiet) notify(data.revision);
  return result;
}

function notify(revision: number): void {
  lastRevision = revision;
  for (const listener of [...listeners]) listener();
}

function onStorage(event: StorageEvent): void {
  if (event.key !== DATA_KEY && event.key !== null) return;
  const { revision } = read();
  if (revision !== lastRevision) notify(revision);
}

/** Calls `listener` when sample data changes in this tab or another one. */
export function subscribe(listener: Listener): () => void {
  if (listeners.size === 0) {
    lastRevision = read().revision;
    window.addEventListener('storage', onStorage);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener('storage', onStorage);
  };
}

export const sessionCookie = {
  get: () => window.sessionStorage.getItem(SESSION_KEY),
  set: (id: string) => window.sessionStorage.setItem(SESSION_KEY, id),
  clear: () => window.sessionStorage.removeItem(SESSION_KEY),
};

/** Puts the original sample data back and signs everyone out. */
export function resetSampleData(): void {
  const revision = read().revision + 1;
  sessionCookie.clear();
  window.localStorage.setItem(DATA_KEY, JSON.stringify({ ...seed(Date.now()), revision }));
  notify(revision);
}
