import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { refreshSession } from '../../lib/api/http';
import { sessionEvents } from '../../lib/auth/sessionEvents';
import { tokenStore } from '../../lib/auth/tokenStore';
import type { AuthResponse, UserProfile } from '../../lib/auth/types';
import * as authApi from './api';
import { AuthContext, type AuthContextValue, type AuthStatus } from './AuthContext';

interface AuthState {
  status: AuthStatus;
  user: UserProfile | null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<AuthState>({ status: 'loading', user: null });

  const applySession = useCallback((session: AuthResponse) => {
    tokenStore.set(session.accessToken);
    setState({ status: 'authenticated', user: session.user });
  }, []);

  const endSession = useCallback(() => {
    tokenStore.clear();
    queryClient.clear();
    setState({ status: 'anonymous', user: null });
  }, [queryClient]);

  // On load: restore the session from the HttpOnly refresh cookie, if any.
  useEffect(() => {
    let active = true;
    refreshSession()
      .then((session) => {
        if (active) {
          setState({ status: 'authenticated', user: session.user });
        }
      })
      .catch(() => {
        if (active) {
          setState({ status: 'anonymous', user: null });
        }
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(
    () =>
      sessionEvents.subscribe((event) => {
        switch (event.type) {
          case 'refreshed':
            setState({ status: 'authenticated', user: event.session.user });
            break;
          case 'expired':
            endSession();
            toast.info('Your session has expired. Please sign in again.');
            break;
          case 'password-change-required':
            setState((current) =>
              current.user ? { ...current, user: { ...current.user, mustChangePassword: true } } : current,
            );
            break;
        }
      }),
    [endSession],
  );

  const login = useCallback(
    async (identifier: string, password: string) => {
      const session = await authApi.login(identifier, password);
      queryClient.clear();
      applySession(session);
      return session.user;
    },
    [applySession, queryClient],
  );

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // Ending the local session is what matters; the server token expires anyway.
    }
    endSession();
  }, [endSession]);

  const value = useMemo<AuthContextValue>(
    () => ({ status: state.status, user: state.user, login, logout, applySession }),
    [state, login, logout, applySession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
