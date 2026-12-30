import { ApiError, isApiErrorCode } from './api-error';

/** Empty when the dashboard's own host passes /admin on to the backend, as it does in development. */
const BACKEND = (import.meta.env.VITE_ADMIN_API_URL ?? '').replace(/\/+$/, '');
const TIMEOUT_MS = 30_000;
/** Open pages load again this often, and when someone comes back to the tab. */
const REFRESH_EVERY_MS = 30_000;
/** Coming back to a tab causes several browser events at once. */
const SETTLE_MS = 50;

type Listener = () => void;

/** Reads something. Reading never keeps anyone signed in. */
export const get = <T>(path: string): Promise<T> => request<T>(path, { method: 'GET' });

/** Sends something that no open page shows, such as a step of signing in. */
export const send = <T = void>(path: string, body: object = {}): Promise<T> =>
  request<T>(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

/** Makes a change. Open pages load again afterwards, also when it failed: someone else may have been first. */
export async function change<T = void>(path: string, body: object = {}): Promise<T> {
  try {
    return await send<T>(path, body);
  } finally {
    tell(refreshListeners);
  }
}

async function request<T>(path: string, init: RequestInit): Promise<T> {
  let response: Response;
  let body: unknown;
  try {
    // The browser adds the session cookie. This code never sees it.
    response = await fetch(`${BACKEND}/admin${path}`, {
      ...init,
      credentials: 'include',
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.status === 204) return undefined as T;
    body = await response.json();
  } catch {
    throw noAnswer();
  }
  if (response.ok) return body as T;
  const error = readError(body);
  if (error.code === 'signed-out' || error.code === 'not-allowed') tell(doubtListeners);
  throw error;
}

const noAnswer = () => new ApiError('no-answer', 'The dashboard did not answer.');

/** Anything not written by our backend, such as an error page of a server in between, is no answer. */
function readError(body: unknown): ApiError {
  const error = (body as { error?: { code?: unknown; message?: unknown; retryAt?: unknown } } | null)?.error;
  if (!isApiErrorCode(error?.code) || typeof error.message !== 'string') return noAnswer();
  return new ApiError(error.code, error.message, typeof error.retryAt === 'number' ? error.retryAt : undefined);
}

// Keeping open pages up to date ------------------------------------------------

const refreshListeners = new Set<Listener>();
const doubtListeners = new Set<Listener>();
let interval: ReturnType<typeof setInterval> | undefined;
let settling: ReturnType<typeof setTimeout> | undefined;

function tell(listeners: Set<Listener>): void {
  for (const listener of [...listeners]) listener();
}

function onReturn(): void {
  if (document.visibilityState === 'hidden') return;
  clearTimeout(settling);
  settling = setTimeout(() => tell(refreshListeners), SETTLE_MS);
}

/** Calls `listener` when a page should load again: after a change, on return to the tab, and now and then. */
export function onRefresh(listener: Listener): () => void {
  if (refreshListeners.size === 0) {
    window.addEventListener('focus', onReturn);
    window.addEventListener('online', onReturn);
    document.addEventListener('visibilitychange', onReturn);
    interval = setInterval(() => {
      if (document.visibilityState !== 'hidden') tell(refreshListeners);
    }, REFRESH_EVERY_MS);
  }
  refreshListeners.add(listener);
  return () => {
    refreshListeners.delete(listener);
    if (refreshListeners.size > 0) return;
    window.removeEventListener('focus', onReturn);
    window.removeEventListener('online', onReturn);
    document.removeEventListener('visibilitychange', onReturn);
    clearInterval(interval);
    clearTimeout(settling);
  };
}

/** Calls `listener` when the backend refuses a call because the session or the role is not what this page thinks. */
export function onSessionDoubt(listener: Listener): () => void {
  doubtListeners.add(listener);
  return () => doubtListeners.delete(listener);
}
