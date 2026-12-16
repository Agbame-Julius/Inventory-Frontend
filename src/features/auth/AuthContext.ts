import { createContext, useContext } from 'react';
import type { AuthResponse, UserProfile } from '../../lib/auth/types';

export type AuthStatus = 'loading' | 'authenticated' | 'anonymous';

export interface AuthContextValue {
  status: AuthStatus;
  user: UserProfile | null;
  login: (identifier: string, password: string) => Promise<UserProfile>;
  logout: () => Promise<void>;
  /** Adopt a session returned by the API (e.g. after a password change). */
  applySession: (session: AuthResponse) => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) {
    throw new Error('useAuth must be used inside <AuthProvider>');
  }
  return value;
}
