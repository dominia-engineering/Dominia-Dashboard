import { useEffect, useRef, useState, type FormEvent } from 'react';
import { fullTime, timeLeft } from '../../shared/format-time';
import { LIMITS } from '../../shared/limits';
import { Button } from '../../shared/ui/Button';
import { FormError, TextArea } from '../../shared/ui/Fields';
import { Actions, Callout, ChangePreview, ChangeResult, Facts, Help, Stack } from '../../shared/ui/Layout';
import { useAction } from '../../shared/use-action';
import * as api from './api';
import { AskedBy } from './AskedBy';
import type { ApprovalRequest, TeamRequest } from './types';
import { outcomeOf, resultOf, STATUS, subjectOf } from './wording';

interface DecidedDetailsProps {
  request: ApprovalRequest;
  now: number;
  /** The buttons that were used are gone, so the keyboard needs a new place. */
  onDone: () => void;
}

export function DecidedDetails({ request, now, onDone }: DecidedDetailsProps) {
  const { status, decidedAt, decidedBy } = request;
  const outcome = outcomeOf(request);
  const [emailSent, setEmailSent] = useState(false);
  const wasDecided = status === 'approved' || status === 'declined';
  return (
    <>
      <ChangeResult lines={resultOf(request)} />
      <Callout title={outcome.title}>
        <Help>{outcome.help}</Help>
      </Callout>
      {request.area === 'Team' && request.linkEmail === 'not-sent' && (
        <EmailAgain
          request={request}
          now={now}
          onSent={() => {
            setEmailSent(true);
            onDone();
          }}
        />
      )}
      {request.area === 'Team' && request.linkEmail === 'sent' && emailSent && (
        <Callout title="The email was sent" role="status">
          <Help>It went to {request.email}.</Help>
        </Callout>
      )}
      <AskedBy request={request} />
      <Facts
        items={[
          ['Asked', fullTime(request.askedAt, now)],
          [wasDecided ? 'Decided' : STATUS[status], decidedAt === null ? '' : `${fullTime(decidedAt, now)}, by ${decidedBy}`],
        ]}
      />
      {request.undo && <Undo request={request} onClosed={onDone} />}
    </>
  );
}

/** The approval stands, but the person has no link yet. */
function EmailAgain({ request, now, onSent }: { request: TeamRequest; now: number; onSent: () => void }) {
  const { busy, problem, run, fail } = useAction();

  async function send() {
    let sent = false;
    const answered = await run(async () => {
      sent = await api.sendEmail(request.id);
    }, 'The email was not sent.');
    if (!answered) return;
    if (sent) onSent();
    else fail('The email was not sent this time either. Wait a moment, then try again.');
  }

  return (
    <>
      <Callout title="The email was not sent" role="status">
        <Help>
          {request.personName} has no link yet. Send it again to {request.email}.
          {request.decidedAt !== null && ` It can be used for ${timeLeft(request.decidedAt + LIMITS.inviteLifetimeMs, now)} more.`}
        </Help>
      </Callout>
      {problem && (
        <FormError>
          <span>{problem}</span>
        </FormError>
      )}
      <Actions>
        <Button main aria-disabled={busy} onClick={() => void send()}>
          Send again
        </Button>
      </Actions>
    </>
  );
}

function Undo({ request, onClosed }: { request: ApprovalRequest; onClosed: () => void }) {
  const [open, setOpen] = useState(false);
  if (request.undo === 'blocked') {
    return <Help>Undo has to wait: another request about {subjectOf(request)} is waiting for approval.</Help>;
  }
  if (open) {
    const cancel = () => {
      setOpen(false);
      onClosed();
    };
    return <UndoForm request={request} onSent={onClosed} onCancel={cancel} />;
  }
  return (
    <>
      <Actions>
        <Button onClick={() => setOpen(true)}>Undo this change</Button>
      </Actions>
      <Help>Undo asks for the old value. It needs approval too.</Help>
    </>
  );
}

function UndoForm({ request, onSent, onCancel }: { request: ApprovalRequest; onSent: () => void; onCancel: () => void }) {
  const { busy, problem, run } = useAction();
  const form = useRef<HTMLFormElement>(null);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string>();

  const focusReason = () => form.current?.querySelector('textarea')?.focus();
  useEffect(focusReason, []);

  async function send(event: FormEvent) {
    event.preventDefault();
    const text = reason.trim();
    setReasonError(text ? undefined : 'Write a reason.');
    if (!text) {
      focusReason();
      return;
    }
    if (await run(() => api.askToUndo(request.id, text), 'Your request was not sent.')) onSent();
  }

  return (
    <form ref={form} onSubmit={(event) => void send(event)} noValidate>
      <Stack>
        <ChangePreview oldValue={request.newValue} newValue={request.oldValue} />
        <TextArea
          label="Reason (required)"
          help="The Owner who approves this reads it. It stays in the audit log."
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          error={reasonError}
        />
        {problem && (
          <FormError>
            <span>{problem}</span>
          </FormError>
        )}
        <Actions>
          <Button type="submit" main aria-disabled={busy}>
            Send for approval
          </Button>
          <Button onClick={onCancel}>Cancel</Button>
        </Actions>
      </Stack>
    </form>
  );
}
