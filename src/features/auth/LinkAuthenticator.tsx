import { useState } from 'react';
import { hasCode } from '../../shared/api-error';
import { Button } from '../../shared/ui/Button';
import { CodeField, TickField } from '../../shared/ui/Fields';
import { Actions, Help, Label } from '../../shared/ui/Layout';
import * as api from './api';
import styles from './auth.module.css';
import { FormMessage } from './FormMessage';
import { SignInFrame } from './SignInFrame';
import type { LinkStep as LinkStepData } from './types';
import { useSubmit } from './useSubmit';

/** In groups of four, so it is easier to type. Authenticator apps ignore the spaces. */
const inGroups = (key: string) => key.replace(/(.{4})(?=.)/g, '$1 ');

interface LinkAuthenticatorProps {
  setup: LinkStepData;
  /** After a recovery code: the lost phone is replaced before the dashboard opens. */
  replacesPhone?: boolean;
  onDone: () => Promise<void>;
  /** It took too long. `isLinked`: the app was linked already, so the password and a code work. */
  onExpired: (isLinked: boolean) => void;
}

/** Link an authenticator app, then save the recovery codes. For joining, a reset, or a lost phone. */
export function LinkAuthenticator({ setup, replacesPhone = false, onDone, onExpired }: LinkAuthenticatorProps) {
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  async function orExpire(work: () => Promise<void>, isLinked: boolean) {
    try {
      await work();
    } catch (error) {
      if (!hasCode(error, 'signed-out')) throw error;
      onExpired(isLinked);
    }
  }
  return recoveryCodes ? (
    <RecoveryCodes
      codes={recoveryCodes}
      onSaved={() =>
        orExpire(async () => {
          await api.finishLinking(setup.pendingId);
          await onDone();
        }, true)
      }
    />
  ) : (
    <LinkStep
      setup={setup}
      replacesPhone={replacesPhone}
      onCode={(code) =>
        orExpire(async () => setRecoveryCodes(await api.linkAuthenticator(setup.pendingId, code)), false)
      }
    />
  );
}

interface LinkStepProps {
  setup: LinkStepData;
  replacesPhone: boolean;
  onCode: (code: string) => Promise<void>;
}

function LinkStep({ setup, replacesPhone, onCode }: LinkStepProps) {
  const [code, setCode] = useState('');
  const [fieldError, setFieldError] = useState<string>();
  const { message, busy, onSubmit } = useSubmit(async () => {
    const missing = code.length < 6;
    setFieldError(missing ? 'Enter all 6 digits.' : undefined);
    if (missing) return;
    await onCode(code).catch((error: unknown) => {
      // The old code is no use now, so clear it for the next one.
      setCode('');
      throw error;
    });
  });

  return (
    <SignInFrame title={replacesPhone ? 'Link your new phone' : 'Link your authenticator app'}>
      <form className={styles.form} onSubmit={onSubmit} noValidate>
        {replacesPhone && (
          <p>You used a recovery code, so link a new phone now. Your old phone and old recovery codes then stop working.</p>
        )}
        <p>Add Dominia to an authenticator app on your phone. Scan this code or type in the key, then enter the code the app shows.</p>
        <img className={styles.qr} src={setup.qrCode} alt="QR code with the setup key" />
        <div className={styles.pair}>
          <Label>Setup key</Label>
          <span className={styles.key}>{inGroups(setup.setupKey)}</span>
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
