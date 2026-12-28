import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { whyItFailed } from '../../shared/api-error';
import { CodeCancelled, useSession } from '../../shared/session';
import { Button, ButtonLink } from '../../shared/ui/Button';
import { focusFirstError, FormError, TextArea } from '../../shared/ui/Fields';
import { Actions, Callout, ChangePreview, Help, Split, Stack } from '../../shared/ui/Layout';
import * as api from './api';
import type { TeamChange } from './types';

interface RequestFormProps {
  /** Fields above the reason, such as the new role. */
  children?: ReactNode;
  oldValue: string;
  newValue: string;
  affected: { title: string; help: string };
  cancelTo: string;
  /** Checks its own fields and returns the change, or null after showing what is missing. */
  buildChange: (reason: string) => TeamChange | null;
  onSent: () => void;
}

/** Every Team action: old value, new value, who is affected, a reason, then Send for approval. */
export function RequestForm({ children, oldValue, newValue, affected, cancelTo, buildChange, onSent }: RequestFormProps) {
  const { withFreshCode } = useSession();
  const form = useRef<HTMLFormElement>(null);
  const sending = useRef(false);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string>();
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function send() {
    if (sending.current) return;
    const text = reason.trim();
    setReasonError(text ? undefined : 'Write a reason.');
    const change = buildChange(text);
    if (!text || !change) {
      setProblem(null);
      requestAnimationFrame(() => focusFirstError(form.current));
      return;
    }
    sending.current = true;
    setBusy(true);
    setProblem(null);
    try {
      await withFreshCode(() => api.sendForApproval(change));
      onSent();
    } catch (error) {
      if (!(error instanceof CodeCancelled)) setProblem(whyItFailed(error));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    void send();
  }

  return (
    <form ref={form} onSubmit={onSubmit} noValidate>
      <Split>
        <Stack>
          {children}
          <TextArea
            label="Reason (required)"
            help="The Owner who approves this reads it. It stays in the audit log."
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            error={reasonError}
          />
          {problem && (
            <FormError>
              <span>Your request was not sent. {problem} Nothing changed.</span>
            </FormError>
          )}
          <Actions>
            <Button type="submit" main aria-disabled={busy}>
              {problem ? 'Try again' : 'Send for approval'}
            </Button>
            <ButtonLink to={cancelTo}>Cancel</ButtonLink>
          </Actions>
        </Stack>
        <Stack>
          <h2>What will happen</h2>
          <ChangePreview oldValue={oldValue} newValue={newValue} />
          <Callout title={affected.title}>
            <Help>{affected.help}</Help>
          </Callout>
          <Help>Nothing changes until a second Owner approves.</Help>
        </Stack>
      </Split>
    </form>
  );
}
