import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider, type RouteObject } from 'react-router-dom';
import { vi } from 'vitest';
import { AuthContext, type AuthContextValue } from '../features/auth/AuthContext';
import type { UserProfile } from '../lib/auth/types';

export function makeUser(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    id: 'u-1',
    fullName: 'Ama Mensah',
    email: 'admin@demomart.test',
    phone: '+233200000001',
    role: 'TENANT_ADMIN',
    mustChangePassword: false,
    tenantId: 't-1',
    tenantName: 'Demo Mart',
    ...overrides,
  };
}

export function makeAuth(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  return {
    status: 'anonymous',
    user: null,
    login: vi.fn(),
    logout: vi.fn().mockResolvedValue(undefined),
    applySession: vi.fn(),
    ...overrides,
  };
}

/** Renders routes at {@code path} with a fake auth state. Returns the router to inspect the location. */
export function renderWithAuth(routes: RouteObject[], path: string, auth: AuthContextValue) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const view = render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={auth}>
        <RouterProvider router={router} />
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
  return { router, ...view };
}
