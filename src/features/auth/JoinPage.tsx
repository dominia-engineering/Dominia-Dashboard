import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { hasCode } from '../../shared/api-error';
import { timeLeft } from '../../shared/format-time';
import { LIMITS } from '../../shared/limits';
import { Button, ButtonLink } from '../../shared/ui/Button';
import { focusFirstError, TextField } from '../../shared/ui/Fields';
import { Help, Label } from '../../shared/ui/Layout';
import { ErrorMessage, LoadingMessage } from '../../shared/ui/StateMessage';
import { useLoad } from '../../shared/use-load';
import * as api from './api';
import styles from './auth.module.css';
import { useAuth } from './auth-context';
import { FormMessage } from './FormMessage';
import { LinkAuthenticator } from './LinkAuthenticator';
import { messageFor } from './messages';
import { SignInFrame } from './SignInFrame';
import type { Invite, LinkStep } from './types';
import { useSubmit } from './useSubmit';

/**
 * Opened from an invite or a reset link. The secret comes after the "#", which a browser never sends to
 * the website's host. It is taken out of the address bar at once, so it is not in the history either.
 */
export function JoinPage() {
  const { hash } = useLocation();
  const navigate = useNavigate();
  const given = hash.slice(1);
  const [token, setToken] = useState(given);
  // Another link was opened in this tab.
  if (given && given !== token) setToken(given);
  useEffect(() => {
    if (given) navigate('/join', { replace: true });
  }, [given, navigate]);

  if (token) return <Joining key={token} token={token} />;
  return (
    <SignInFrame title="Set up your account">
      <div className={styles.pair} role="alert">
        <b>Open the link from your email again.</b>
        <Help>For your safety, this page forgets the link when it is loaded again. Until an authenticator app is linked, the link still works.</Help>
      </div>
    </SignInFrame>
  );
}

/** See the role, set a password, link an authenticator app, save the codes. */
function Joining({ token }: { token: string }) {
  const { refresh } = useAuth();
  const navigate = useNavigate();
  const invite = useLoad(useCallback(() => api.openInvite(token), [token]));
  const [started, setStarted] = useState(false);
  const [next, setNext] = useState<LinkStep | null>(null);

  if (next) {
    const finish = async () => {
      await refresh();
      navigate('/', { replace: true });
    };
    const startAgain = (isLinked: boolean) => {
      if (isLinked) return navigate('/sign-in', { replace: true });
      setNext(null);
      setStarted(false);
    };
    return <LinkAuthenticator setup={next} onDone={finish} onExpired={startAgain} />;
  }
  if (invite.status === 'ready' && started) {
    return <PasswordStep token={token} email={invite.data.email} onNext={setNext} />;
  }

  const isReset =
    (invite.status === 'ready' && invite.data.kind === 'reset') ||
    (invite.status === 'error' && hasCode(invite.error, 'reset-expired'));
  return (
    <SignInFrame title={isReset ? 'Set up sign-in again' : 'Join the team'}>
      {invite.status === 'loading' && <LoadingMessage />}
      {invite.status === 'error' && <InviteProblem error={invite.error} onRetry={invite.retry} />}
      {invite.status === 'ready' && <InviteDetails invite={invite.data} onStart={() => setStarted(true)} />}
    </SignInFrame>
  );
}

function InviteProblem({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const used = hasCode(error, 'invite-used');
  if (!used && !hasCode(error, 'invite-expired') && !hasCode(error, 'reset-expired')) {
    return <ErrorMessage what="The link did not open" changed="Nothing changed." onRetry={onRetry} />;
  }
  const { text, next } = messageFor(error);
  return (
    <div className={styles.pair} role="alert">
      <b>{text}</b>
      {used ? <ButtonLink to="/sign-in">Go to sign-in</ButtonLink> : <Help>{next}</Help>}
    </div>
  );
}

function InviteDetails({ invite, onStart }: { invite: Invite; onStart: () => void }) {
  const [now] = useState(() => Date.now());
  const isReset = invite.kind === 'reset';
  return (
    <div className={styles.form}>
      <div className={styles.pair}>
        <Label>{isReset ? 'Role' : 'Invited as'}</Label>
        <span className={styles.value}>{invite.role}</span>
      </div>
      <TextField label="Work email" type="email" value={invite.email} readOnly />
      <p>You will set a {isReset && 'new '}password and link an authenticator app.</p>
      <Button main wide onClick={onStart}>
        {isReset ? 'Start' : 'Set up account'}
      </Button>
      <Help>
        {isReset ? 'Link' : 'Invite'} expires in {timeLeft(invite.expiresAt, now)}
      </Help>
    </div>
  );
}

interface PasswordStepProps {
  token: string;
  email: string;
  onNext: (next: LinkStep) => void;
}

function PasswordStep({ token, email, onNext }: PasswordStepProps) {
  const form = useRef<HTMLFormElement>(null);
  const [password, setPassword] = useState('');
  const [repeated, setRepeated] = useState('');
  const [errors, setErrors] = useState<{ password?: string; repeated?: string }>({});
  const { message, busy, onSubmit } = useSubmit(async () => {
    const found: typeof errors = {};
    if (password.length < LIMITS.minPasswordLength) found.password = `Use at least ${LIMITS.minPasswordLength} characters.`;
    else if (repeated !== password) found.repeated = 'The two passwords are not the same.';
    setErrors(found);
    if (found.password || found.repeated) {
      requestAnimationFrame(() => focusFirstError(form.current));
      return;
    }
    onNext(await api.acceptInvite(token, password));
  });

  return (
    <SignInFrame title="Set a password">
      <form ref={form} className={styles.form} onSubmit={onSubmit} noValidate>
        {/* Lets a password manager save the password under the right account. */}
        <input type="email" autoComplete="username" value={email} readOnly hidden />
        <TextField
          label="New password"
          type="password"
          autoComplete="new-password"
          help={`At least ${LIMITS.minPasswordLength} characters.`}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={errors.password}
        />
        <TextField
          label="Repeat the password"
          type="password"
          autoComplete="new-password"
          value={repeated}
          onChange={(event) => setRepeated(event.target.value)}
          error={errors.repeated}
        />
        <FormMessage message={message} />
        <Button type="submit" main wide aria-disabled={busy}>
          Continue
        </Button>
      </form>
    </SignInFrame>
  );
}
