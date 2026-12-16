import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../lib/api/http';
import { page, tenantSummary } from '../../test/fixtures';
import { renderWithProviders } from '../../test/renderWithProviders';
import { fetchTenants } from './api';
import { TenantsPage } from './TenantsPage';

vi.mock('./api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./api')>()),
  fetchTenants: vi.fn(),
}));
const mockedFetch = vi.mocked(fetchTenants);

describe('TenantsPage', () => {
  beforeEach(() => {
    mockedFetch.mockReset();
  });

  it('lists tenants and flags failed credential SMS', async () => {
    mockedFetch.mockResolvedValue(
      page([
        tenantSummary(),
        tenantSummary({ id: 't-2', name: 'Tamale Traders', active: false, credentialsSmsStatus: 'FAILED', userCount: 1 }),
      ]),
    );
    renderWithProviders(<TenantsPage />);

    expect(await screen.findByText('Demo Mart')).toBeInTheDocument();
    expect(screen.getByText('Tamale Traders')).toBeInTheDocument();
    expect(screen.getByText('SMS failed')).toBeInTheDocument();
    expect(within(screen.getByRole('list')).getByText('Inactive')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Tamale Traders/ })).toHaveAttribute('href', '/admin/tenants/t-2');
  });

  it('searches after typing stops and resets to the first page', async () => {
    mockedFetch.mockResolvedValue(page([tenantSummary()]));
    renderWithProviders(<TenantsPage />);
    await screen.findByText('Demo Mart');

    await userEvent.type(screen.getByLabelText('Search tenants'), 'sun');

    await waitFor(() =>
      expect(mockedFetch).toHaveBeenLastCalledWith({ search: 'sun', status: 'all', page: 0, size: 20 }),
    );
  });

  it('shows an empty state that depends on whether filters are applied', async () => {
    mockedFetch.mockResolvedValue(page([]));
    renderWithProviders(<TenantsPage />);
    expect(await screen.findByText('No tenants yet')).toBeInTheDocument();

    await userEvent.selectOptions(screen.getByLabelText('Filter by status'), 'inactive');
    expect(await screen.findByText('No tenants match your search')).toBeInTheDocument();
  });

  it('shows an error with retry', async () => {
    mockedFetch.mockImplementation(async () => {
      throw new ApiError(500, 'Server unavailable', 'INTERNAL_ERROR');
    });
    renderWithProviders(<TenantsPage />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Server unavailable');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});
