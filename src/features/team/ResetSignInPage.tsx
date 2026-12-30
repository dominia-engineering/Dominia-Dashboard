import { useNavigate } from 'react-router-dom';
import { Callout, Help, TooFewOwnersWarning } from '../../shared/ui/Layout';
import { PersonAction } from './PersonAction';
import { RequestForm } from './RequestForm';

export function ResetSignInPage() {
  const navigate = useNavigate();
  return (
    <PersonAction title="Reset sign-in">
      {(person) =>
        person.hasSignInToReset ? (
          <RequestForm
            oldValue={person.signInSetup}
            newValue="Must set a new password and link an authenticator app again"
            affected={{
              title: `${person.name} is signed out everywhere`,
              help: 'They get a link that lasts 24 hours, to set a new password and link an authenticator app. The old password and recovery codes stop working.',
            }}
            cancelTo={`/team/people/${person.id}`}
            buildChange={(reason) => ({ action: 'reset-sign-in', personId: person.id, reason })}
            onSent={() => navigate(`/team/people/${person.id}`)}
          >
            {person.resetLeavesTooFewOwners && <TooFewOwnersWarning name={person.name} />}
          </RequestForm>
        ) : (
          <Callout title="Nothing to reset">
            <Help>{person.name} has not set up sign-in yet.</Help>
          </Callout>
        )
      }
    </PersonAction>
  );
}
