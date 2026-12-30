import { useState } from 'react';
import { Button, TextButton } from '../../shared/ui/Button';
import { CodeField, TextField } from '../../shared/ui/Fields';
import { Help } from '../../shared/ui/Layout';
import styles from './auth.module.css';
import { FormMessage } from './FormMessage';
import { MESSAGES } from './messages';
import type { Proof } from './types';
import { useSubmit } from './useSubmit';

interface CodeFormProps {
  submitLabel: string;
  lostPhone: boolean;
  onLostPhoneChange: (lostPhone: boolean) => void;
  onProof: (proof: Proof) => Promise<void>;
}

/** Asks for the 6-digit code, or for a recovery code when the phone is lost. */
export function CodeForm({ submitLabel, lostPhone, onLostPhoneChange, onProof }: CodeFormProps) {
  return lostPhone ? (
    <RecoveryStep submitLabel={submitLabel} onProof={onProof} onBack={() => onLostPhoneChange(false)} />
  ) : (
    <CodeStep submitLabel={submitLabel} onProof={onProof} onLostPhone={() => onLostPhoneChange(true)} />
  );
}

type StepProps = Pick<CodeFormProps, 'submitLabel' | 'onProof'>;

function CodeStep({ submitLabel, onProof, onLostPhone }: StepProps & { onLostPhone: () => void }) {
  const [code, setCode] = useState('');
  const [fieldError, setFieldError] = useState<string>();
  const { message, busy, onSubmit } = useSubmit(async () => {
    const missing = code.length < 6;
    setFieldError(missing ? 'Enter all 6 digits.' : undefined);
    if (missing) return;
    await onProof({ kind: 'code', value: code }).catch((error: unknown) => {
      // The old code is no use now, so clear it for the next one.
      setCode('');
      throw error;
    });
  });

  return (
    <form className={styles.form} onSubmit={onSubmit} noValidate>
      <CodeField
        label="From your authenticator app"
        help="Each code works once. A new one comes every 30 seconds."
        value={code}
        onChange={setCode}
        error={fieldError}
      />
      <FormMessage message={message} />
      <Button type="submit" main wide aria-disabled={busy}>
        {submitLabel}
      </Button>
      <div>
        <TextButton onClick={onLostPhone}>Lost your phone?</TextButton>
      </div>
    </form>
  );
}

function RecoveryStep({ submitLabel, onProof, onBack }: StepProps & { onBack: () => void }) {
  const [code, setCode] = useState('');
  const [fieldError, setFieldError] = useState<string>();
  const { message, busy, onSubmit } = useSubmit(async () => {
    const missing = code.trim() === '';
    setFieldError(missing ? 'Enter one of your recovery codes.' : undefined);
    if (!missing) await onProof({ kind: 'recovery', value: code });
  });

  return (
    <form className={styles.form} onSubmit={onSubmit} noValidate>
      <p>{MESSAGES.lostPhone}</p>
      <TextField
        label="Recovery code"
        help="Each code works once."
        value={code}
        onChange={(event) => setCode(event.target.value)}
        error={fieldError}
        autoComplete="off"
        spellCheck={false}
      />
      <FormMessage message={message} />
      <Button type="submit" main wide aria-disabled={busy}>
        {submitLabel}
      </Button>
      <Help>No code left? Ask an Owner for a reset.</Help>
      <div>
        <TextButton onClick={onBack}>Back to the 6-digit code</TextButton>
      </div>
    </form>
  );
}
