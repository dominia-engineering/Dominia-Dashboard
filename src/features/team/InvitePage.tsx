import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ROLES, type Role } from '../../shared/roles';
import { ChoiceField, TextField } from '../../shared/ui/Fields';
import { PageHeader } from '../../shared/ui/Layout';
import { RequestForm } from './RequestForm';

interface Errors {
  name?: string;
  email?: string;
  role?: string;
}

export function InvitePage() {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const who = name.trim() || 'This person';

  return (
    <>
      <PageHeader
        section="Team"
        title="Invite person"
        help="They get an invite after a second Owner approves"
        back={{ to: '/team', label: 'Back to Team' }}
      />
      <RequestForm
        oldValue="No access"
        newValue={role ?? 'Choose a role'}
        affected={{
          title: `${who} can join the team`,
          help: 'The invite lasts 24 hours. They set a password and link an authenticator app.',
        }}
        cancelTo="/team"
        buildChange={(reason) => {
          const found: Errors = {};
          if (!name.trim()) found.name = 'Enter a name.';
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) found.email = 'Enter a full email address.';
          if (!role) found.role = 'Choose a role.';
          setErrors(found);
          if (found.name || found.email || !role) return null;
          return { action: 'invite', name: name.trim(), email: email.trim(), role, reason };
        }}
        onSent={() => navigate('/team', { state: { sent: `You asked to invite ${name.trim()} as ${role}.` } })}
      >
        <TextField
          label="Name"
          autoComplete="off"
          value={name}
          onChange={(event) => setName(event.target.value)}
          error={errors.name}
        />
        <TextField
          label="Work email"
          type="email"
          autoComplete="off"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={errors.email}
        />
        <ChoiceField label="Role" options={ROLES} value={role} onChange={setRole} error={errors.role} />
      </RequestForm>
    </>
  );
}
