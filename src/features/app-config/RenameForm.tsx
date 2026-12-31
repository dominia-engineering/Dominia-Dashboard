import { useRef, useState, type FormEvent } from 'react';
import { LIMITS } from '../../shared/limits';
import { Button, TextLink } from '../../shared/ui/Button';
import { focusFirstError, FormError, TextArea, TextField } from '../../shared/ui/Fields';
import { Actions, Callout, ChangePreview, Facts, Help, Split, Stack } from '../../shared/ui/Layout';
import { useAction } from '../../shared/use-action';
import * as api from './api';
import type { RenameRequest, Territory } from './types';

interface RenameFormProps {
  territory: Territory;
  onSent: (request: RenameRequest) => void;
  onCancel: () => void;
}

/** Undefined when it is fine. The backend checks the rest, such as characters that cannot be seen. */
function problemWithName(name: string): string | undefined {
  const { min, max } = LIMITS.territoryName;
  if (name.length < min) return 'Enter a new name.';
  if (name.length > max) return `Use at most ${max} characters. This is ${name.length}.`;
}

function problemWithReason(reason: string): string | undefined {
  const max = LIMITS.maxReasonLength;
  if (!reason) return 'Write a reason.';
  if (reason.length > max) return `Use at most ${max} characters. This is ${reason.length}.`;
}

/** The old and new name, what stays the same and a reason, then Send for approval. */
export function RenameForm({ territory, onSent, onCancel }: RenameFormProps) {
  const { busy, problem, run, fail } = useAction();
  const form = useRef<HTMLFormElement>(null);
  const [name, setName] = useState('');
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<{ name?: string | undefined; reason?: string | undefined }>({});
  const newName = name.trim();

  async function send(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const why = reason.trim();
    const found = { name: problemWithName(newName), reason: problemWithReason(why) };
    setErrors(found);
    if (found.name || found.reason) {
      // An earlier answer of the backend is about something else.
      fail(null);
      requestAnimationFrame(() => focusFirstError(form.current));
      return;
    }
    await run(async () => onSent(await api.askForName(territory.id, newName, why)), 'Your request was not sent.');
  }

  return (
    <form ref={form} onSubmit={(event) => void send(event)} noValidate>
      <Split>
        <Stack>
          <Facts
            items={[
              ['Name now', territory.name],
              ['City', territory.city],
              ['District', territory.district ?? 'No district'],
            ]}
          />
          <TextField
            label="New name (required)"
            help={`At most ${LIMITS.territoryName.max} characters. An emoji can count as two or more.`}
            autoComplete="off"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setErrors({ ...errors, name: undefined });
            }}
            error={errors.name}
          />
          <TextArea
            label="Reason (required)"
            help="The Owner who approves this reads it. It stays in the audit log."
            value={reason}
            onChange={(event) => {
              setReason(event.target.value);
              setErrors({ ...errors, reason: undefined });
            }}
            error={errors.reason}
          />
          {problem && (
            <FormError>
              <span>{problem}</span>
            </FormError>
          )}
          {territory.isWaiting && (
            <Callout title="A new name is already waiting for approval">
              <TextLink to="/approvals">Open Approvals</TextLink>
            </Callout>
          )}
          <Actions>
            <Button type="submit" main aria-disabled={busy}>
              {problem ? 'Try again' : 'Send for approval'}
            </Button>
            <Button aria-disabled={busy} onClick={() => !busy && onCancel()}>
              Cancel
            </Button>
          </Actions>
        </Stack>
        <Stack>
          <h2>What will happen</h2>
          <ChangePreview oldValue={territory.name} newValue={newName || 'Type a new name'} />
          <Callout title="Only the name changes">
            <Help>
              The owner, borders, contests and old activity entries stay the same. The owner of the territory gets no message.
            </Help>
          </Callout>
          <Help>Nothing changes until another person, an Owner, approves.</Help>
        </Stack>
      </Split>
    </form>
  );
}
