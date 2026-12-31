import * as backend from './index';

/**
 * Answers fetch in tests the way the real backend does: the same addresses, bodies and error answers
 * as in its docs/ADMIN_API.md. A call the real one would refuse is refused here too.
 */
export async function answer(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const { pathname: path, searchParams } = new URL(String(input), window.location.origin);
  const { method = 'GET', headers, credentials, body } = init;
  if (credentials !== 'include') return refuse(401, 'signed-out', 'The call did not send the cookie.');
  if (method === 'POST' && (new Headers(headers).get('content-type') !== 'application/json' || typeof body !== 'string')) {
    return refuse(400, 'invalid', 'Send JSON.');
  }
  const [, id = ''] = /^\/admin\/(?:team|approvals|app-config|territories)\/([^/]+)(?:\/[^/]+)?$/.exec(path) ?? [];
  const route = id && id !== 'requests' ? `${method} ${path.replace(`/${id}`, '/:id')}` : `${method} ${path}`;
  const work = ROUTES[route];
  if (!work) return refuse(404, 'not-found', `No such address: ${route}`);
  try {
    const result = await work(typeof body === 'string' ? JSON.parse(body) : {}, decodeURIComponent(id), searchParams);
    return result === undefined ? new Response(null, { status: 204 }) : Response.json(result);
  } catch (error) {
    if (!(error instanceof Error && 'code' in error)) throw error;
    const { code, message, retryAt } = error as Error & { code: string; retryAt?: number };
    return refuse(STATUS[code] ?? 400, code, message, retryAt);
  }
}

const refuse = (status: number, code: string, message: string, retryAt?: number) =>
  Response.json({ error: { code, message, retryAt } }, { status });

const STATUS: Record<string, number> = { 'no-match': 401, 'signed-out': 401, 'not-allowed': 403, unavailable: 503 };

/** The sample backend accepts one fixed code, so its QR code and key lead nowhere. */
const withSetup = (next: backend.NextStep | null) =>
  next?.step === 'link' ? { ...next, qrCode: 'data:image/svg+xml,%3Csvg/%3E', setupKey: 'SAMPLEKEYFORTEST' } : next;

// The bodies are read as they come: a wrong one makes the test that sent it fail.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ROUTES: Record<string, (body: any, id: string, query: URLSearchParams) => Promise<unknown>> = {
  'GET /admin/auth/session': () => backend.getSession(),
  'POST /admin/auth/keep-active': () => backend.keepSessionActive(),
  'POST /admin/auth/sign-out': () => backend.signOut(),
  'POST /admin/auth/confirm-code': ({ proof }) => backend.confirmCode(proof),
  'POST /admin/auth/sign-in': async ({ email, password }) => withSetup(await backend.signIn(email, password)),
  'POST /admin/auth/verify-code': async ({ pendingId, proof }) => ({
    next: withSetup(await backend.finishSignIn(pendingId, proof)),
  }),
  'POST /admin/auth/open-invite': ({ token }) => backend.openInvite(token),
  'POST /admin/auth/accept-invite': async ({ token, password }) => withSetup(await backend.acceptInvite(token, password)),
  'POST /admin/auth/link-authenticator': async ({ pendingId, code }) => ({
    recoveryCodes: await backend.linkAuthenticator(pendingId, code),
  }),
  'POST /admin/auth/finish-linking': async ({ pendingId }) => {
    await backend.finishLinking(pendingId);
    return { next: null };
  },
  'GET /admin/team': () => backend.listTeam(),
  'GET /admin/team/:id': (_, id) => backend.getPerson(id),
  'POST /admin/team/requests': (change) => backend.requestTeamChange(change),
  'GET /admin/approvals': () => backend.listRequests(),
  'POST /admin/approvals/:id/approve': (_, id) => backend.approveRequest(id),
  'POST /admin/approvals/:id/decline': (_, id) => backend.declineRequest(id),
  'POST /admin/approvals/:id/withdraw': (_, id) => backend.withdrawRequest(id),
  'POST /admin/approvals/:id/undo': ({ reason }, id) => backend.requestUndo(id, reason),
  'POST /admin/approvals/:id/send-email': (_, id) => backend.sendEmail(id),
  'GET /admin/app-config': () => backend.listSettings(),
  'GET /admin/app-config/:id/history': (_, key) => backend.listHistory(key),
  'GET /admin/territories': (_, __, query) => backend.searchTerritories(query.get('search')),
  'POST /admin/territories/:id/rename': (body, id) => backend.renameTerritory(id, body),
  'GET /admin/audit-log': (_, __, query) => backend.listAuditEntries(query.get('before')),
};
