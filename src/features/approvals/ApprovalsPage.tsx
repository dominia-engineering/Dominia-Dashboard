import { useRef, useState } from 'react';
import { useSession } from '../../shared/session';
import { Button } from '../../shared/ui/Button';
import { Actions, PageHeader, Split } from '../../shared/ui/Layout';
import { EmptyMessage, ErrorMessage, LoadingMessage } from '../../shared/ui/StateMessage';
import ui from '../../shared/ui/ui.module.css';
import { useLoad, type Loaded } from '../../shared/use-load';
import { useNow } from '../../shared/use-now';
import * as api from './api';
import styles from './approvals.module.css';
import { RequestDetails } from './RequestDetails';
import { RequestList } from './RequestList';
import type { ApprovalRequest } from './types';
import { isForYou } from './wording';

const TABS = ['Waiting', 'Decided'] as const;
type Tab = (typeof TABS)[number];

function summary(requests: Loaded<ApprovalRequest[]>): string {
  if (requests.status === 'loading') return 'Loading';
  if (requests.status === 'error') return 'Not loaded';
  const count = requests.data.filter(isForYou).length;
  return count === 0 ? 'Nothing for you to decide' : `${count} for you to decide`;
}

export function ApprovalsPage() {
  const requests = useLoad(api.listRequests, api.onRequestsChange);
  const [tab, setTab] = useState<Tab>('Waiting');

  return (
    <>
      <PageHeader section="Safe change" title="Approvals" help={summary(requests)} />
      <div role="group" aria-label="Show">
        <Actions>
          {TABS.map((name) => (
            <Button key={name} strong={name === tab} aria-pressed={name === tab} onClick={() => setTab(name)}>
              {name}
            </Button>
          ))}
        </Actions>
      </div>
      {requests.status === 'ready' ? (
        <Requests key={tab} tab={tab} all={requests.data} />
      ) : (
        <section className={ui.panel}>
          {requests.status === 'loading' ? (
            <LoadingMessage />
          ) : (
            <ErrorMessage what="The approvals did not load" changed="Nothing changed." onRetry={requests.retry} />
          )}
        </section>
      )}
    </>
  );
}

function Requests({ tab, all }: { tab: Tab; all: ApprovalRequest[] }) {
  const now = useNow();
  const details = useRef<HTMLDivElement>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const shown = all.filter((request) => (request.status === 'waiting') === (tab === 'Waiting'));
  const selected = all.find((request) => request.id === selectedId);
  // The choice is fixed, even for the first row: a new request at the top, or a decision made by
  // someone else, must never change what the Approve button acts on.
  const first = shown[0];
  if (!selected && first) setSelectedId(first.id);

  if (!selected) {
    return (
      <section className={ui.panel}>
        <Empty tab={tab} />
      </section>
    );
  }

  function select(id: string) {
    setSelectedId(id);
    // On a narrow screen the details are below the list.
    requestAnimationFrame(() => details.current?.scrollIntoView?.({ block: 'nearest' }));
  }

  const related = all.filter(
    (request) => request.status === 'waiting' && request.email === selected.email && request.id !== selected.id,
  );
  return (
    <Split>
      <section className={`${ui.panel} ${ui.panelFlush}`} aria-label={`${tab} requests`}>
        {shown.length > 0 ? (
          <RequestList requests={shown} selectedId={selected.id} now={now} onSelect={select} />
        ) : (
          <div className={styles.empty}>
            <Empty tab={tab} />
          </div>
        )}
      </section>
      <div ref={details}>
        <RequestDetails key={selected.id} request={selected} related={related} now={now} />
      </div>
    </Split>
  );
}

function Empty({ tab }: { tab: Tab }) {
  const { person } = useSession();
  const isOwner = person.role === 'Owner';
  if (tab === 'Decided') {
    return (
      <EmptyMessage
        title="Nothing decided yet"
        why={isOwner ? 'Requests move here once they are decided.' : 'Only Owners see decided Team requests.'}
      />
    );
  }
  return (
    <EmptyMessage
      title="No approvals waiting"
      why={
        isOwner
          ? 'Every request has been decided. New ones appear here.'
          : 'Only Owners approve Team requests. Requests that Operations can approve come later.'
      }
    />
  );
}
