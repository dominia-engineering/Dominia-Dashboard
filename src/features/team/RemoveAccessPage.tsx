import { useNavigate } from 'react-router-dom';
import { Callout, Help } from '../../shared/ui/Layout';
import { PersonAction } from './PersonAction';
import { RequestForm } from './RequestForm';

export function RemoveAccessPage() {
  const navigate = useNavigate();
  return (
    <PersonAction title="Remove access" isRemoval>
      {(person) => (
        <RequestForm
          oldValue={person.role}
          newValue="No access"
          affected={
            person.hasSignInToReset
              ? { title: `${person.name} is signed out everywhere`, help: 'They cannot sign in again.' }
              : { title: `${person.name} cannot join`, help: 'The invite link stops working.' }
          }
          cancelTo={`/team/people/${person.id}`}
          buildChange={(reason) => ({ action: 'remove-access', personId: person.id, reason })}
          onSent={() => navigate(`/team/people/${person.id}`)}
        >
          {person.waiting.map((request) => (
            <Callout key={request.id} title={request.title}>
              <Help>This is also waiting. It is cancelled if the removal is approved first.</Help>
            </Callout>
          ))}
        </RequestForm>
      )}
    </PersonAction>
  );
}
