import { useEffect, useId, useRef } from 'react';
import { Tag } from '../../shared/ui/Layout';
import ui from '../../shared/ui/ui.module.css';
import styles from './approvals.module.css';
import { DecidedDetails } from './DecidedDetails';
import type { ApprovalRequest } from './types';
import { WaitingDetails } from './WaitingDetails';
import { STATUS } from './wording';

interface RequestDetailsProps {
  request: ApprovalRequest;
  /** Other waiting requests about the same person. */
  related: ApprovalRequest[];
  now: number;
}

/** One request. When it is decided it stays on screen and shows the result. */
export function RequestDetails({ request, related, now }: RequestDetailsProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  const decidedHere = useRef(false);
  const tagId = useId();
  const { status } = request;

  // The pressed button is gone after a decision, so keyboard users continue at the heading.
  useEffect(() => {
    if (status !== 'waiting' && decidedHere.current) heading.current?.focus();
  }, [status]);

  return (
    <section className={`${ui.panel} ${ui.stack}`} aria-label="Request">
      <div className={styles.detailHead}>
        <h2 ref={heading} tabIndex={-1} aria-describedby={tagId}>
          {request.title}
        </h2>
        <span id={tagId}>
          <Tag>{STATUS[status]}</Tag>
        </span>
      </div>
      {status === 'waiting' ? (
        <WaitingDetails request={request} related={related} onDeciding={(deciding) => (decidedHere.current = deciding)} />
      ) : (
        <DecidedDetails request={request} now={now} onUndoClosed={() => heading.current?.focus()} />
      )}
    </section>
  );
}
