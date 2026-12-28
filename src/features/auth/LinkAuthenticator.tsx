import { useState } from 'react';
import { Button } from '../../shared/ui/Button';
import { CodeField, TickField } from '../../shared/ui/Fields';
import { Actions, Help, Label } from '../../shared/ui/Layout';
import * as api from './api';
import styles from './auth.module.css';
import { FormMessage } from './FormMessage';
import { SignInFrame } from './SignInFrame';
import { useSubmit } from './useSubmit';

/** Made up. A real backend sends a new key for each person, usually with a QR code. */
const SAMPLE_SETUP_KEY = 'SAMP LEKE YFOR DOMI NIAX';

interface LinkAuthenticatorProps {
  pendingId: string;
  /** After a recovery code: the lost phone is replaced before the dashboard opens. */
  replacesPhone?: boolean;
  onDone: () => Promise<void>;
}

/** Link an authenticator app, then save the recovery codes. For joining, a reset, or a lost phone. */
export function LinkAuthenticator({ pendingId, replacesPhone = false, onDone }: LinkAuthenticatorProps) {
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  return recoveryCodes ? (
    <RecoveryCodes
      codes={recoveryCodes}
      onSaved={async () => {
        await api.finishLinking(pendingId);
        await onDone();
      }}
    />
  ) : (
    <LinkStep pendingId={pendingId} replacesPhone={replacesPhone} onLinked={setRecoveryCodes} />
  );
}

interface LinkStepProps {
  pendingId: string;
  replacesPhone: boolean;
  onLinked: (codes: string[]) => void;
}

function LinkStep({ pendingId, replacesPhone, onLinked }: LinkStepProps) {
  const [code, setCode] = useState('');
  const [fieldError, setFieldError] = useState<string>();
  const { message, busy, onSubmit } = useSubmit(async () => {
    const missing = code.length < 6;
    setFieldError(missing ? 'Enter all 6 digits.' : undefined);
    if (!missing) onLinked(await api.linkAuthenticator(pendingId, code));
  });

  return (
    <SignInFrame title={replacesPhone ? 'Link your new phone' : 'Link your authenticator app'}>
      <form className={styles.form} onSubmit={onSubmit} noValidate>
        {replacesPhone && (
          <p>You used a recovery code, so link a new phone now. Your old phone and old recovery codes then stop working.</p>
        )}
        <p>Add Dominia to an authenticator app on your phone. Type in this key, then enter the code the app shows.</p>
        <div className={styles.pair}>
          <Label>Setup key</Label>
          <span className={styles.key}>{SAMPLE_SETUP_KEY}</span>
          <Help>Sample only: the key does nothing, and the code is always 417205.</Help>
        </div>
        <CodeField
          label="From your authenticator app"
          help="The code changes every 30 seconds."
          value={code}
          onChange={setCode}
          error={fieldError}
        />
        <FormMessage message={message} />
        <Button type="submit" main wide aria-disabled={busy}>
          Link app
        </Button>
      </form>
    </SignInFrame>
  );
}

function RecoveryCodes({ codes, onSaved }: { codes: string[]; onSaved: () => Promise<void> }) {
  const [saved, setSaved] = useState(false);
  const [fieldError, setFieldError] = useState<string>();
  const [copyResult, setCopyResult] = useState('');
  const { message, busy, onSubmit } = useSubmit(async () => {
    setFieldError(saved ? undefined : 'Save the codes, then tick this box.');
    if (saved) await onSaved();
  });

  async function copy() {
    try {
      await navigator.clipboard.writeText(codes.join('\n'));
      setCopyResult('Copied.');
    } catch {
      setCopyResult('Could not copy. Use Download, or write the codes down.');
    }
  }

  function download() {
    const url = URL.createObjectURL(new Blob([`Dominia recovery codes\n\n${codes.join('\n')}\n`], { type: 'text/plain' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'dominia-recovery-codes.txt';
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <SignInFrame title="Save your recovery codes">
      <form className={styles.form} onSubmit={onSubmit} noValidate>
        <p>If you lose your phone, one of these codes signs you in. Each code works once. You will not see them again.</p>
        <ul className={styles.codes}>
          {codes.map((code) => (
            <li key={code}>{code}</li>
          ))}
        </ul>
        <Actions>
          <Button onClick={copy}>Copy</Button>
          <Button onClick={download}>Download</Button>
          <span role="status">
            <Help>{copyResult}</Help>
          </span>
        </Actions>
        <TickField label="I have saved these" checked={saved} onChange={setSaved} error={fieldError} />
        <FormMessage message={message} />
        <Button type="submit" main wide aria-disabled={busy}>
          Open the dashboard
        </Button>
      </form>
    </SignInFrame>
  );
}
