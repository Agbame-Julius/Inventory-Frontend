import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../lib/api/http';
import { page, salesPerson } from '../../test/fixtures';
import { renderWithProviders } from '../../test/renderWithProviders';
import { createSalesPerson, fetchSalesPersons, setSalesPersonActive } from './api';
import { SalesPersonsPage } from './SalesPersonsPage';

vi.mock('./api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./api')>()),
  fetchSalesPersons: vi.fn(),
  createSalesPerson: vi.fn(),
  setSalesPersonActive: vi.fn(),
  resetSalesPersonPassword: vi.fn(),
}));

describe('SalesPersonsPage', () => {
  beforeEach(() => {
    vi.mocked(fetchSalesPersons).mockResolvedValue(
      page([salesPerson(), salesPerson({ id: 's-2', fullName: 'Kwame Tetteh', active: false })]),
    );
    vi.mocked(createSalesPerson).mockReset();
    vi.mocked(setSalesPersonActive).mockReset();
  });

  it('lists staff with their status and actions', async () => {
    renderWithProviders(<SalesPersonsPage />);
    expect(await screen.findByText('Kofi Boateng')).toBeInTheDocument();
    expect(screen.getByText('Kwame Tetteh')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Reset password' })).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Activate' })).toBeInTheDocument();
  });

  it('adds a sales person and shows a phone already in use next to the field', async () => {
    vi.mocked(createSalesPerson).mockImplementation(async () => {
      throw new ApiError(409, 'in use', 'LOGIN_ALREADY_IN_USE', {
        phone: 'This phone number is already used by another account',
      });
    });
    renderWithProviders(<SalesPersonsPage />);
    await screen.findByText('Kofi Boateng');
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: /Add sales person/ }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText('Full name'), 'Esi Mensah');
    await user.type(within(dialog).getByLabelText('Phone number'), '0550000001');
    await user.click(within(dialog).getByRole('button', { name: 'Add and send SMS' }));

    expect(createSalesPerson).toHaveBeenCalledWith({ fullName: 'Esi Mensah', phone: '0550000001', email: undefined });
    expect(await within(dialog).findByText('This phone number is already used by another account')).toBeInTheDocument();
  });

  it('asks before deactivating', async () => {
    vi.mocked(setSalesPersonActive).mockResolvedValue(salesPerson({ active: false }));
    renderWithProviders(<SalesPersonsPage />);
    await screen.findByText('Kofi Boateng');

    await userEvent.click(screen.getByRole('button', { name: 'Deactivate' }));
    const dialog = screen.getByRole('alertdialog');
    expect(dialog).toHaveTextContent('signed out immediately');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Deactivate' }));

    expect(setSalesPersonActive).toHaveBeenCalledWith('s-1', false);
  });
});
