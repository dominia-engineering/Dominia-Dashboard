import { createContext, useContext } from 'react';
import type { SessionInfo } from './types';

export interface Auth {
  /** Null while the first check is running. */
  session: SessionInfo | null;
  /** True when that first check got no answer. */
  failed: boolean;
  /** Asks the backend again who is signed in. */
  refresh: () => Promise<void>;
}

export const AuthContext = createContext<Auth | null>(null);

export function useAuth(): Auth {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('useAuth needs AuthProvider around it.');
  return auth;
}
