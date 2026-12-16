import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../lib/api/http';
import { renderWithProviders } from '../../test/renderWithProviders';
import { changePassword } from './api';
import { ChangePasswordForm } from './ChangePasswordForm';

vi.mock('./api', () => ({ changePassword: vi.fn() }));
const mockedChangePassword = vi.mocked(changePassword);

async function fill(current: string, next: string, confirm: string) {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Current password'), current);
  await user.type(screen.getByLabelText('New password'), next);
  await user.type(screen.getByLabelText('Repeat new password'), confirm);
  await user.click(screen.getByRole('button', { name: 'Change password' }));
}

describe('ChangePasswordForm', () => {
  beforeEach(() => {
    mockedChangePassword.mockReset();
  });

  it('applies the password rules and the confirmation check in the browser', async () => {
    renderWithProviders(<ChangePasswordForm onSuccess={vi.fn()} />);

    await fill('Demo1234', 'lettersonly', 'different1');

    expect(await screen.findByText('Password must contain at least one number')).toBeInTheDocument();
    expect(screen.getByText('Passwords do not match')).toBeInTheDocument();
    expect(mockedChangePassword).not.toHaveBeenCalled();
  });

  it('submits a valid change and hands the new session to the caller', async () => {
    const session = {
      accessToken: 't',
      tokenType: 'Bearer' as const,
      expiresIn: 900,
      user: { id: 'u', fullName: 'Ama', role: 'TENANT_ADMIN' as const, mustChangePassword: false },
    };
    mockedChangePassword.mockResolvedValue(session);
    const onSuccess = vi.fn();
    renderWithProviders(<ChangePasswordForm onSuccess={onSuccess} />);

    await fill('Demo1234', 'NewSecret99', 'NewSecret99');

    await vi.waitFor(() => expect(onSuccess).toHaveBeenCalledWith(session));
    expect(mockedChangePassword).toHaveBeenCalledWith('Demo1234', 'NewSecret99');
  });

  it('shows server-side field errors next to the field', async () => {
    mockedChangePassword.mockImplementation(async () => {
      throw new ApiError(400, 'Current password is incorrect', 'CURRENT_PASSWORD_INCORRECT', {
        currentPassword: 'Current password is incorrect',
      });
    });
    renderWithProviders(<ChangePasswordForm onSuccess={vi.fn()} />);

    await fill('Wrong1234', 'NewSecret99', 'NewSecret99');

    expect(await screen.findByText('Current password is incorrect')).toBeInTheDocument();
  });
});
