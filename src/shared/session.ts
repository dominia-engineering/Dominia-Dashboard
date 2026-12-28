import { createContext, useContext } from 'react';
import type { Role } from './roles';

/** The signed-in person, as every feature sees them. Sign in provides it; features only use it. */
export interface StaffSession {
  person: { id: string; name: string; role: Role };
  signOut: () => void;
  /**
   * Runs a high-impact action. If the last code is too old, asks for a new one and runs the
   * action again. Rejects with CodeCancelled if the person closes the question.
   */
  withFreshCode: <T>(action: () => Promise<T>) => Promise<T>;
}

export class CodeCancelled extends Error {}

export const SessionContext = createContext<StaffSession | null>(null);

export function useSession(): StaffSession {
  const session = useContext(SessionContext);
  if (!session) throw new Error('useSession is only for pages shown after sign-in.');
  return session;
}
