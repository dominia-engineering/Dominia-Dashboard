import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { hasCode } from '../../shared/api-error';
import { LIMITS } from '../../shared/limits';
import { CodeCancelled, SessionContext, type StaffSession } from '../../shared/session';
import { Button } from '../../shared/ui/Button';
import { Dialog } from '../../shared/ui/Dialog';
import * as api from './api';
import { AuthContext, type Auth } from './auth-context';
import { CodeForm } from './CodeForm';
import { IdleWarning } from './IdleWarning';
import type { Proof, SessionInfo } from './types';

const ACTIVITY_EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel'] as const;
/** Activity is reported at most this often. */
const REPORT_EVERY_MS = 5_000;

type Checked = SessionInfo & { checkedAt: number };
type Question = { resolve: () => void; reject: (reason: Error) => void };

/** Knows who is signed in, watches the time limits and asks for the code again when needed. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Checked | null>(null);
  const [question, setQuestion] = useState<Question | null>(null);
  const latest = useRef(0);

  const refresh = useCallback(async () => {
    const mine = ++latest.current;
    const info = await api.getSession();
    if (mine === latest.current) setSession({ ...info, checkedAt: Date.now() });
  }, []);

  // A removal, a reset or a role change made in another tab reaches this tab through here.
  useEffect(() => {
    const check = () => void refresh();
    check();
    return api.onSessionChange(check);
  }, [refresh]);

  const signedIn = session?.state === 'signed-in' ? session : null;
  const warnAt = signedIn ? signedIn.idleEndsAt - LIMITS.idleWarningMs : 0;
  // Only a fresh check may show the warning: another tab may have kept this session active.
  const showWarning = signedIn !== null && signedIn.checkedAt >= warnAt;

  useEffect(() => {
    if (!signedIn) return;
    const { endsAt } = signedIn;
    const check = () => {
      if (Date.now() >= Math.min(warnAt, endsAt)) void refresh();
    };
    const timer = setInterval(check, 1000);
    // Browsers slow timers down in hidden tabs, so check at once when the tab is opened again.
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, [signedIn, warnAt, refresh]);

  const stayActive = useCallback(async () => {
    await api.keepSessionActive();
    await refresh();
  }, [refresh]);

  // While the warning is open, only its own button keeps the person signed in.
  const watchActivity = signedIn !== null && !showWarning;
  useEffect(() => {
    if (!watchActivity) return;
    let reportedAt = 0;
    const onActivity = () => {
      if (Date.now() - reportedAt < REPORT_EVERY_MS) return;
      reportedAt = Date.now();
      void stayActive();
    };
    for (const name of ACTIVITY_EVENTS) window.addEventListener(name, onActivity, { passive: true });
    return () => {
      for (const name of ACTIVITY_EVENTS) window.removeEventListener(name, onActivity);
    };
  }, [watchActivity, stayActive]);

  const signOut = useCallback(async () => {
    await api.signOut();
    // Set here, not by a check: only this moment is a chosen sign-out, with no page to return to.
    latest.current += 1;
    setSession({ state: 'signed-out', reason: 'signed-out', checkedAt: Date.now() });
  }, []);

  const withFreshCode = useCallback(async <T,>(action: () => Promise<T>): Promise<T> => {
    try {
      return await action();
    } catch (error) {
      if (!hasCode(error, 'code-needed')) throw error;
    }
    await new Promise<void>((resolve, reject) => setQuestion({ resolve, reject }));
    return action();
  }, []);

  const auth = useMemo<Auth>(() => ({ session, refresh }), [session, refresh]);
  const person = signedIn?.person;
  const { id, name, role } = person ?? {};
  const staffSession = useMemo<StaffSession | null>(
    () => (id && name && role ? { person: { id, name, role }, signOut: () => void signOut(), withFreshCode } : null),
    [id, name, role, signOut, withFreshCode],
  );

  return (
    <AuthContext.Provider value={auth}>
      <SessionContext.Provider value={staffSession}>
        {children}
        {signedIn && question && (
          <CodeQuestion
            onCancel={() => {
              setQuestion(null);
              question.reject(new CodeCancelled());
            }}
            onConfirmed={() => {
              setQuestion(null);
              question.resolve();
            }}
          />
        )}
        {signedIn && showWarning && (
          <IdleWarning
            endsAt={Math.min(signedIn.idleEndsAt, signedIn.endsAt)}
            now={signedIn.checkedAt}
            onStay={() => void stayActive()}
            onSignOut={() => void signOut()}
          />
        )}
      </SessionContext.Provider>
    </AuthContext.Provider>
  );
}

function CodeQuestion({ onCancel, onConfirmed }: { onCancel: () => void; onConfirmed: () => void }) {
  const [lostPhone, setLostPhone] = useState(false);
  const confirm = async (proof: Proof) => {
    await api.confirmCode(proof);
    onConfirmed();
  };
  return (
    <Dialog title={lostPhone ? 'Lost your phone?' : 'Enter your code'} onCancel={onCancel}>
      <p>Your last code is over 10 minutes old. This change needs a new one.</p>
      <CodeForm submitLabel="Confirm" lostPhone={lostPhone} onLostPhoneChange={setLostPhone} onProof={confirm} />
      <Button onClick={onCancel}>Cancel</Button>
    </Dialog>
  );
}
