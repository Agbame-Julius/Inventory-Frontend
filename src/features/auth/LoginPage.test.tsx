import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { RouteObject } from 'react-router-dom';
import { ApiError } from '../../lib/api/http';
import { makeAuth, makeUser, renderWithAuth } from '../../test/renderWithAuth';
import { LoginPage } from './LoginPage';

const routes: RouteObject[] = [
  { path: '/login', element: <LoginPage /> },
  { path: '/dashboard', element: <p>dashboard</p> },
  { path: '/sell', element: <p>sales home</p> },
  { path: '/change-password', element: <p>change password</p> },
];

async function fillAndSubmit(identifier: string, password: string) {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Email or phone number'), identifier);
  await user.type(screen.getByLabelText('Password'), password);
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
}

describe('LoginPage', () => {
  it('validates required fields before calling the API', async () => {
    const auth = makeAuth();
    renderWithAuth(routes, '/login', auth);

    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Enter your email or phone number')).toBeInTheDocument();
    expect(screen.getByText('Enter your password')).toBeInTheDocument();
    expect(auth.login).not.toHaveBeenCalled();
  });

  it('signs in and opens the home page for the role', async () => {
    const login = vi.fn().mockResolvedValue(makeUser({ role: 'SALES_PERSON' }));
    const { router } = renderWithAuth(routes, '/login', makeAuth({ login }));

    await fillAndSubmit('0200000002', 'Demo1234');

    expect(login).toHaveBeenCalledWith('0200000002', 'Demo1234');
    expect(await screen.findByText('sales home')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/sell');
  });

  it('sends users with a temporary password to the change-password page', async () => {
    const login = vi.fn().mockResolvedValue(makeUser({ mustChangePassword: true }));
    renderWithAuth(routes, '/login', makeAuth({ login }));

    await fillAndSubmit('admin@demomart.test', 'Temp1234');

    expect(await screen.findByText('change password')).toBeInTheDocument();
  });

  it('shows the message from the server when sign-in fails', async () => {
    const login = vi.fn().mockRejectedValue(
      new ApiError(423, 'Too many failed sign-in attempts. Try again in 15 minutes.', 'ACCOUNT_LOCKED'),
    );
    renderWithAuth(routes, '/login', makeAuth({ login }));

    await fillAndSubmit('admin@demomart.test', 'wrong');

    expect(await screen.findByRole('alert')).toHaveTextContent('Try again in 15 minutes');
  });
});
