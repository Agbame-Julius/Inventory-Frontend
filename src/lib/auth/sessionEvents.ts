import type { AuthResponse } from './types';

/** Events raised by the API client that the AuthProvider reacts to. */
export type SessionEvent =
  | { type: 'refreshed'; session: AuthResponse }
  | { type: 'expired' }
  | { type: 'password-change-required' };

type Listener = (event: SessionEvent) => void;

const listeners = new Set<Listener>();

export const sessionEvents = {
  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  emit(event: SessionEvent): void {
    listeners.forEach((listener) => listener(event));
  },
};
