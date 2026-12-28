import { shortTime, timeAgo } from '../../shared/format-time';
import { Help } from '../../shared/ui/Layout';
import styles from './approvals.module.css';
import type { ApprovalRequest } from './types';
import { summaryOf } from './wording';

interface RequestListProps {
  requests: ApprovalRequest[];
  selectedId: string | null;
  now: number;
  onSelect: (id: string) => void;
}

export function RequestList({ requests, selectedId, now, onSelect }: RequestListProps) {
  return (
    <ul className={styles.list}>
      {requests.map((request) => (
        <li key={request.id}>
          <button type="button" aria-pressed={request.id === selectedId} onClick={() => onSelect(request.id)}>
            <b>{request.title}</b>
            <span className={styles.time}>
              {request.decidedAt === null ? timeAgo(request.askedAt, now) : shortTime(request.decidedAt, now)}
            </span>
            <Help>{summaryOf(request)}</Help>
          </button>
        </li>
      ))}
    </ul>
  );
}
