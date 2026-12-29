import type { ReactNode } from 'react';
import { fullTime, timeLeft } from '../../shared/format-time';
import { ButtonLink } from '../../shared/ui/Button';
import { Actions, Callout, Facts, Help, PageHeader, Panel, Split, Tag } from '../../shared/ui/Layout';
import { EmptyMessage, LoadingMessage } from '../../shared/ui/StateMessage';
import { Table, TimeCell } from '../../shared/ui/Table';
import { useNow } from '../../shared/use-now';
import { PersonProblem } from './PersonProblem';
import type { PersonDetails } from './types';
import { usePerson } from './usePerson';

export function PersonPage() {
  const person = usePerson();
  const name = person.status === 'ready' ? person.data.name : person.status === 'loading' ? 'Loading' : 'Person';
  return (
    <>
      <PageHeader section="Team" title={name} back={{ to: '/team', label: 'Back to Team' }} />
      {person.status === 'loading' && <LoadingMessage />}
      {person.status === 'error' && <PersonProblem error={person.error} onRetry={person.retry} />}
      {person.status === 'ready' && <Details person={person.data} />}
    </>
  );
}

function Details({ person }: { person: PersonDetails }) {
  const now = useNow();
  const facts: [string, ReactNode][] = [
    ['Role', person.role],
    ['Status', <Tag key="status">{person.status}</Tag>],
    ['Work email', person.email],
  ];
  if (person.linkExpiresAt) {
    const label = person.hasSignInToReset ? 'Reset link' : 'Invite';
    facts.push([label, person.linkExpiresAt > now ? `Expires in ${timeLeft(person.linkExpiresAt, now)}` : 'Expired']);
  }
  const notSent = person.status === 'Invite not sent' || person.status === 'Reset link not sent';
  return (
    <>
      <Split>
        <Panel title="Access">
          <Facts items={facts} />
          {notSent && (
            <Callout title="The email was not sent">
              <Help>{person.name} has no link yet. To send it again, open Approvals, then Decided.</Help>
            </Callout>
          )}
        </Panel>
        <Panel title="Actions">
          <PersonActions person={person} now={now} />
        </Panel>
      </Split>
      <Table
        label={`Sign-in history for ${person.name}`}
        title="Sign-in history"
        columns={[{ label: 'When' }, { label: 'Signed in with' }]}
        message={
          person.signIns.length === 0 && (
            <EmptyMessage title="No sign-ins yet" why={`${person.name} has not signed in to the dashboard.`} />
          )
        }
      >
        {person.signIns.map((signIn) => (
          <tr key={signIn.at}>
            <TimeCell>{fullTime(signIn.at, now)}</TimeCell>
            <td>{signIn.method}</td>
          </tr>
        ))}
      </Table>
    </>
  );
}

function PersonActions({ person, now }: { person: PersonDetails; now: number }) {
  const base = `/team/people/${person.id}`;
  if (person.waiting.length > 0) {
    const removalWaits = person.waiting.some((request) => request.isRemoval);
    return (
      <>
        {person.waiting.map((request) => (
          <Callout key={request.id} title={request.title} role="status">
            <Help>
              Waiting for approval. Asked by {request.askedBy}, {fullTime(request.askedAt, now)}. A second Owner must decide
              this{removalWaits ? '.' : ' before anything else can change, except a removal.'}
            </Help>
          </Callout>
        ))}
        {!removalWaits && (
          <Actions>
            <ButtonLink to={`${base}/remove-access`}>Remove access</ButtonLink>
          </Actions>
        )}
      </>
    );
  }
  return (
    <>
      <Actions>
        <ButtonLink to={`${base}/change-role`}>Change role</ButtonLink>
        {person.hasSignInToReset && <ButtonLink to={`${base}/reset-sign-in`}>Reset sign-in</ButtonLink>}
        <ButtonLink to={`${base}/remove-access`}>Remove access</ButtonLink>
      </Actions>
      <Help>Each one waits for a second Owner to approve.</Help>
    </>
  );
}
