import { useRef, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { hasCode } from '../../shared/api-error';
import { Button } from '../../shared/ui/Button';
import { focusFirstError, TextField } from '../../shared/ui/Fields';
import { Callout, Help } from '../../shared/ui/Layout';
import * as api from './api';
import styles from './auth.module.css';
import { useAuth } from './auth-context';
import { CodeForm } from './CodeForm';
import { FormMessage } from './FormMessage';
import { LinkAuthenticator } from './LinkAuthenticator';
import { MESSAGES, signedOutMessage } from './messages';
import { SignInFrame } from './SignInFrame';
import type { NextStep, Proof } from './types';
import { useSubmit } from './useSubmit';

/** The page to go back to after signing in again. Browsers read // and /\ as another site. */
function returnAddress(state: unknown): string {
  const from = (state as { from?: unknown } | null)?.from;
  return typeof from === 'string' && /^\/(?![/\\])/.test(from) ? from : '/';
}

export function SignInPage() {
  const { session, refresh } = useAuth();
  const { state } = useLocation();
  const [email, setEmail] = useState('');
  const [next, setNext] = useState<NextStep | null>(null);
  const [startedAgain, setStartedAgain] = useState(false);
  const [lostPhone, setLostPhone] = useState(false);

  if (session?.state === 'signed-in') return <Navigate to={returnAddress(state)} replace />;

  // Too long since the password: go back to the first step and say why.
  const startAgain = () => {
    setNext(null);
    setLostPhone(false);
    setStartedAgain(true);
  };

  if (next?.step === 'link') {
    // Without a lost phone this is the first sign-in of one of the first two Owners.
    return <LinkAuthenticator setup={next} replacesPhone={lostPhone} onDone={refresh} onExpired={startAgain} />;
  }

  if (next) {
    const finish = async (proof: Proof) => {
      try {
        const linkPhone = await api.finishSignIn(next.pendingId, proof);
        if (linkPhone) return setNext(linkPhone);
      } catch (error) {
        if (!hasCode(error, 'signed-out')) throw error;
        return startAgain();
      }
      await refresh();
    };
    return (
      <SignInFrame title={lostPhone ? 'Lost your phone?' : 'Enter your code'}>
        <CodeForm submitLabel="Sign in" lostPhone={lostPhone} onLostPhoneChange={setLostPhone} onProof={finish} />
      </SignInFrame>
    );
  }

  const notice = startedAgain
    ? MESSAGES.signedOut
    : session?.state === 'signed-out'
      ? signedOutMessage(session.reason)
      : null;
  return <PasswordStep email={email} onEmailChange={setEmail} notice={notice} onNext={setNext} />;
}

interface PasswordStepProps {
  email: string;
  onEmailChange: (email: string) => void;
  notice: string | null;
  onNext: (next: NextStep) => void;
}

function PasswordStep({ email, onEmailChange, notice, onNext }: PasswordStepProps) {
  const form = useRef<HTMLFormElement>(null);
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const { message, busy, onSubmit } = useSubmit(async () => {
    const found: typeof errors = {};
    if (!email.trim()) found.email = 'Enter your work email.';
    if (!password) found.password = 'Enter your password.';
    setErrors(found);
    if (found.email || found.password) {
      requestAnimationFrame(() => focusFirstError(form.current));
      return;
    }
    onNext(await api.signIn(email, password));
  });

  return (
    <SignInFrame title="Staff sign-in">
      {notice && <Callout title={notice} role="status" />}
      <form ref={form} className={styles.form} onSubmit={onSubmit} noValidate>
        <TextField
          label="Work email"
          type="email"
          autoComplete="username"
          value={email}
          onChange={(event) => onEmailChange(event.target.value)}
          error={errors.email}
        />
        <TextField
          label="Password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={errors.password}
        />
        <FormMessage message={message} />
        <Button type="submit" main wide aria-disabled={busy}>
          Continue
        </Button>
        <Help>Forgot your password? Ask an Owner for a reset.</Help>
        <Help>For Dominia staff only. Players sign in in the app.</Help>
      </form>
    </SignInFrame>
  );
}
