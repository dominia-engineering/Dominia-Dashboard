import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ROLES, type Role } from '../../shared/roles';
import { ChoiceField } from '../../shared/ui/Fields';
import { PersonAction } from './PersonAction';
import { RequestForm } from './RequestForm';
import type { PersonDetails } from './types';

export function ChangeRolePage() {
  return <PersonAction title="Change role">{(person) => <ChangeRoleForm person={person} />}</PersonAction>;
}

function ChangeRoleForm({ person }: { person: PersonDetails }) {
  const navigate = useNavigate();
  const [role, setRole] = useState<Role | null>(null);
  const [error, setError] = useState<string>();
  const personPage = `/team/people/${person.id}`;
  return (
    <RequestForm
      oldValue={person.role}
      newValue={role ?? 'Choose a role'}
      affected={{
        title: `${person.name} is affected`,
        help: role
          ? `The menu changes to the pages ${role} can open, as soon as this is approved.`
          : 'Choose a role to see what changes.',
      }}
      cancelTo={personPage}
      buildChange={(reason) => {
        setError(role ? undefined : 'Choose a role.');
        return role && { action: 'change-role', personId: person.id, role, reason };
      }}
      onSent={() => navigate(personPage)}
    >
      <ChoiceField
        label="New role"
        options={ROLES.filter((option) => option !== person.role)}
        value={role}
        onChange={setRole}
        error={error}
      />
    </RequestForm>
  );
}
