import { Label } from '../../shared/ui/Layout';
import type { ApprovalRequest } from './types';

export function AskedBy({ request }: { request: ApprovalRequest }) {
  return (
    <div>
      <Label>
        Asked by {request.askedByYou ? 'you' : request.askedBy}, {request.askedByRole}
      </Label>
      <p>{request.reason}</p>
    </div>
  );
}
