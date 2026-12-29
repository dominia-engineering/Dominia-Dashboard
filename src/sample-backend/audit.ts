import { requireRole } from './sessions';
import { respond, showEmpty } from './simulate';
import { read } from './store';
import type { AuditEntry, Person, SampleData, TeamRequest } from './types';

type Verb = 'Asked' | 'Asked to undo' | 'Approved' | 'Declined' | 'Withdrew' | 'Cancelled' | 'Asked to send the email again';

/** Writes down one step of a request. The store refuses any change to earlier entries. */
export function addAudit(
  data: SampleData,
  who: Person,
  verb: Verb,
  request: TeamRequest,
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

/** Newest first. */
export function listAuditEntries(): Promise<readonly AuditEntry[]> {
  return respond('page data', () => {
    const data = read();
    requireRole(data, ['Owner']);
    return showEmpty() ? [] : data.audit.toReversed();
  });
}
