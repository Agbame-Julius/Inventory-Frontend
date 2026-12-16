import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { RouteObject } from 'react-router-dom';
import { makeAuth, makeUser, renderWithAuth } from '../../test/renderWithAuth';
import { RequireAuth, RequirePasswordChanged, RequireRole } from './guards';

const routes: RouteObject[] = [
  { path: '/login', element: <p>login page</p> },
  { path: '/change-password', element: <p>change password page</p> },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <RequirePasswordChanged />,
        children: [
          { element: <RequireRole roles={['SUPER_ADMIN']} />, children: [{ path: '/admin', element: <p>admin</p> }] },
          { element: <RequireRole roles={['SALES_PERSON']} />, children: [{ path: '/sell', element: <p>sales</p> }] },
        ],
      },
    ],
  },
];

describe('route guards', () => {
  it('sends anonymous users to the login page and remembers where they were going', () => {
    const { router } = renderWithAuth(routes, '/admin', makeAuth({ status: 'anonymous' }));
    expect(screen.getByText('login page')).toBeInTheDocument();
    expect(router.state.location.state).toEqual({ from: '/admin' });
  });

  it('shows a spinner while the session is being restored', () => {
    renderWithAuth(routes, '/admin', makeAuth({ status: 'loading' }));
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it('keeps a sales person out of the super admin area', () => {
    const user = makeUser({ role: 'SALES_PERSON' });
    renderWithAuth(routes, '/admin', makeAuth({ status: 'authenticated', user }));
    expect(screen.getByText('sales')).toBeInTheDocument();
    expect(screen.queryByText('admin')).not.toBeInTheDocument();
  });

  it('lets the right role in', () => {
    const user = makeUser({ role: 'SUPER_ADMIN', tenantId: undefined, tenantName: undefined });
    renderWithAuth(routes, '/admin', makeAuth({ status: 'authenticated', user }));
    expect(screen.getByText('admin')).toBeInTheDocument();
  });

  it('forces users with a temporary password to change it first', () => {
    const user = makeUser({ role: 'SALES_PERSON', mustChangePassword: true });
    renderWithAuth(routes, '/sell', makeAuth({ status: 'authenticated', user }));
    expect(screen.getByText('change password page')).toBeInTheDocument();
  });
});
