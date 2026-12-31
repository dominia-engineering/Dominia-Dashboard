/** The calls of Approvals. Each request goes to the rules of its own area. */
import { approveOther, declineOther, MAY_ASK, undoOther, viewOther, withdrawOther, type OtherRequestView } from './other-requests';
import * as team from './requests';
import { requireRole } from './sessions';
import { respond, showEmpty } from './simulate';
import { read } from './store';

type AnyView = team.RequestView | OtherRequestView;

const isOther = (id: string) => read().otherRequests.some((request) => request.id === id);

export const approveRequest = (id: string): Promise<AnyView> => (isOther(id) ? approveOther(id) : team.approveRequest(id));
export const declineRequest = (id: string): Promise<AnyView> => (isOther(id) ? declineOther(id) : team.declineRequest(id));
export const withdrawRequest = (id: string): Promise<AnyView> => (isOther(id) ? withdrawOther(id) : team.withdrawRequest(id));
export const requestUndo = (id: string, reason: string): Promise<AnyView> =>
  isOther(id) ? undoOther(id, reason) : team.requestUndo(id, reason);

/** Owners see every request, Operations all but those about the team. Waiting removals come first, then the newest. */
export function listRequests(): Promise<AnyView[]> {
  return respond('page data', () => {
    const data = read();
    const { person } = requireRole(data, MAY_ASK);
    if (showEmpty()) return [];
    const others = data.otherRequests.map((request) => viewOther(data, request, person));
    const all: AnyView[] = [...(person.role === 'Owner' ? team.viewTeamRequests(data, person) : []), ...others];
    const removalFirst = (request: AnyView) => (request.status === 'waiting' && request.action === 'remove-access' ? 0 : 1);
    const latest = (request: AnyView) => request.decidedAt ?? request.askedAt;
    return all.sort((a, b) => removalFirst(a) - removalFirst(b) || latest(b) - latest(a));
  });
}
