import type { ReactNode } from 'react';
import { Callout, Help, PageHeader } from '../../shared/ui/Layout';
import { LoadingMessage } from '../../shared/ui/StateMessage';
import { PersonProblem } from './PersonProblem';
import type { PersonDetails } from './types';
import { usePerson } from './usePerson';

interface PersonActionProps {
  title: string;
  /** A removal is urgent: only another removal is in its way. */
  isRemoval?: boolean;
  children: (person: PersonDetails) => ReactNode;
}

/** The page around one action on one person. It shows the form only when the action is possible. */
export function PersonAction({ title, isRemoval = false, children }: PersonActionProps) {
  const person = usePerson();
  const back =
    person.status === 'ready'
      ? { to: `/team/people/${person.data.id}`, label: `Back to ${person.data.name}` }
      : { to: '/team', label: 'Back to Team' };
  const help = person.status === 'ready' ? `${person.data.name}, ${person.data.role}` : undefined;
  const inTheWay = person.status === 'ready' && person.data.waiting.find((request) => request.isRemoval || !isRemoval);
  return (
    <>
      <PageHeader section="Team" title={title} back={back} {...(help && { help })} />
      {person.status === 'loading' && <LoadingMessage />}
      {person.status === 'error' && <PersonProblem error={person.error} onRetry={person.retry} />}
      {person.status === 'ready' &&
        (inTheWay ? (
          <Callout title={inTheWay.title}>
            <Help>This is already waiting for approval. A second Owner must decide it before you can ask for another change.</Help>
          </Callout>
        ) : (
          children(person.data)
        ))}
    </>
  );
}
