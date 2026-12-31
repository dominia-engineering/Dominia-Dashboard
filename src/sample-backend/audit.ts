import { requireRole } from './sessions';
import { respond, showEmpty } from './simulate';
import { read } from './store';
import type { AuditEntry, OtherRequest, Person, SampleData, TeamRequest } from './types';

type Verb = 'Asked' | 'Asked to undo' | 'Approved' | 'Declined' | 'Withdrew' | 'Cancelled' | 'Asked to send the email again';

/** Writes down one step of a request. The store refuses any change to earlier entries. */
export function addAudit(
  data: SampleData,
  who: Person,
  verb: Verb,
  request: TeamRequest | OtherRequest,
  { title = request.title, reason = request.reason } = {},
): void {
  data.audit.push({
    id: crypto.randomUUID(),
    at: Date.now(),
    who: who.name,
    what: `${verb}: ${title}`,
    oldValue: request.oldValue,
    newValue: request.newValue,
    reason,
    requestId: request.id,
  });
}

/** Writes down something about signing in. Without a person, nobody had signed in yet. */
export function addEvent(data: SampleData, who: Person | null, what: string, reason = ''): void {
  data.audit.push({
    id: crypto.randomUUID(),
    at: Date.now(),
    who: who?.name ?? 'Not signed in',
    what,
    oldValue: '',
    newValue: '',
    reason,
    requestId: null,
  });
}

/** The most entries in one answer, as in the real backend. */
const PAGE = 500;

/** Newest first. With `before`, the ones older than that entry. */
export function listAuditEntries(before: string | null = null): Promise<readonly AuditEntry[]> {
  return respond('page data', () => {
    const data = read();
    requireRole(data, ['Owner']);
    if (showEmpty()) return [];
    const entries = data.audit.toReversed();
    const start = before === null ? 0 : entries.findIndex(({ id }) => id === before) + 1;
    return entries.slice(start, start + PAGE);
  });
}
