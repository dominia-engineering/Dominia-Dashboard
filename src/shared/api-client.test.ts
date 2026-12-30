import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { change, get, onRefresh, onSessionDoubt, send } from './api-client';
import { ApiError } from './api-error';

const server = vi.fn<typeof fetch>();
const answerWith = (status: number, body?: unknown) =>
  server.mockImplementation(async () => (body === undefined ? new Response(null, { status }) : Response.json(body, { status })));
const refusal = (code: string, extra = {}) => ({ error: { code, message: 'Why.', ...extra } });
const failureOf = (call: Promise<unknown>) => call.then(() => null, (error: unknown) => error as ApiError);

beforeEach(() => {
  server.mockReset();
  vi.stubGlobal('fetch', server);
});

describe('a call', () => {
  it('goes to /admin on this host with the cookie, and a read has no body', async () => {
    answerWith(200, { ok: true });
    expect(await get('/team')).toEqual({ ok: true });
    expect(server).toHaveBeenCalledWith('/admin/team', expect.objectContaining({ method: 'GET', credentials: 'include', cache: 'no-store' }));
    expect(server.mock.calls[0]?.[1]?.body).toBeUndefined();
  });

  it('is JSON with a body when it sends something, also when there is nothing to say', async () => {
    answerWith(204);
    expect(await send('/auth/sign-out')).toBeUndefined();
    expect(server).toHaveBeenCalledWith(
      '/admin/auth/sign-out',
      expect.objectContaining({ method: 'POST', credentials: 'include', body: '{}', headers: { 'content-type': 'application/json' } }),
    );
  });
});

describe('a refusal', () => {
  it('keeps the code, the reason and the time', async () => {
    answerWith(429, refusal('paused', { retryAt: 5 }));
    expect(await failureOf(send('/x'))).toMatchObject({ name: 'ApiError', code: 'paused', message: 'Why.', retryAt: 5 });
  });

  it.each([
    ['the network fails', () => server.mockRejectedValue(new TypeError('Failed to fetch'))],
    ['a server in between answers with a page', () => server.mockImplementation(async () => new Response('<html>', { status: 502 }))],
    ['a page comes back instead of data', () => server.mockImplementation(async () => new Response('<html>'))],
    ['the error is not from our backend', () => answerWith(500, { error: 'boom' })],
    ['the code is unknown', () => answerWith(400, refusal('surprise'))],
    ['the error is empty', () => answerWith(500, null)],
  ])('is no-answer when %s', async (_, arrange) => {
    arrange();
    expect(await failureOf(get('/team'))).toMatchObject({ code: 'no-answer' });
  });
});

describe('loading again', () => {
  const page = vi.fn();
  let stop: () => void;
  beforeEach(() => {
    vi.useFakeTimers();
    page.mockReset();
    stop = onRefresh(page);
  });
  afterEach(() => {
    stop();
    vi.restoreAllMocks();
  });

  it('happens after a change, whether it worked or not, and not after a step of signing in', async () => {
    answerWith(204);
    await send('/auth/keep-active');
    expect(page).not.toHaveBeenCalled();
    await change('/team/requests');
    expect(page).toHaveBeenCalledTimes(1);
    answerWith(409, refusal('conflict'));
    await failureOf(change('/team/requests'));
    expect(page).toHaveBeenCalledTimes(2);
  });

  it('happens once on return to the tab, and every 30 seconds', () => {
    window.dispatchEvent(new Event('focus'));
    document.dispatchEvent(new Event('visibilitychange'));
    vi.advanceTimersByTime(100);
    expect(page).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(60_000);
    expect(page).toHaveBeenCalledTimes(3);
  });

  it('waits while the tab is hidden, and ends with the page', () => {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    vi.advanceTimersByTime(90_000);
    expect(page).not.toHaveBeenCalled();
    vi.restoreAllMocks();
    stop();
    window.dispatchEvent(new Event('focus'));
    vi.advanceTimersByTime(90_000);
    expect(page).not.toHaveBeenCalled();
  });
});

it.each([
  ['signed-out', 401, 1],
  ['not-allowed', 403, 1],
  ['conflict', 409, 0],
])('checks the session again after %s: %i', async (code, status, times) => {
  const check = vi.fn();
  const stop = onSessionDoubt(check);
  answerWith(status, refusal(code));
  await failureOf(get('/team'));
  expect(check).toHaveBeenCalledTimes(times);
  stop();
});
