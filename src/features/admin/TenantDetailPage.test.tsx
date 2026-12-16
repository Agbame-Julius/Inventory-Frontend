import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RouteObject } from 'react-router-dom';
import { tenantDetail } from '../../test/fixtures';
import { makeAuth, makeUser, renderWithAuth } from '../../test/renderWithAuth';
import { fetchTenant, resendCredentials, setTenantActive } from './api';
import { TenantDetailPage } from './TenantDetailPage';

vi.mock('./api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./api')>()),
  fetchTenant: vi.fn(),
  setTenantActive: vi.fn(),
  resendCredentials: vi.fn(),
}));

const routes: RouteObject[] = [{ path: '/admin/tenants/:tenantId', element: <TenantDetailPage /> }];

function renderPage() {
  return renderWithAuth(
    routes,
    '/admin/tenants/t-1',
    makeAuth({ status: 'authenticated', user: makeUser({ role: 'SUPER_ADMIN' }) }),
  );
}

describe('TenantDetailPage', () => {
  beforeEach(() => {
    vi.mocked(fetchTenant).mockReset();
    vi.mocked(setTenantActive).mockReset();
    vi.mocked(resendCredentials).mockReset();
  });

  it('asks for confirmation before deactivating, and cancelling does nothing', async () => {
    vi.mocked(fetchTenant).mockResolvedValue(tenantDetail());
    renderPage();

    await userEvent.click(await screen.findByRole('button', { name: 'Deactivate' }));
    const dialog = screen.getByRole('alertdialog');
    expect(dialog).toHaveTextContent('All 4 users of this business will be signed out');

    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(setTenantActive).not.toHaveBeenCalled();
  });

  it('deactivates after confirmation and shows the new state', async () => {
    vi.mocked(fetchTenant).mockResolvedValue(tenantDetail());
    vi.mocked(setTenantActive).mockResolvedValue(
      tenantDetail({ active: false, deactivatedAt: '2026-12-15T12:00:00Z' }),
    );
    renderPage();

    await userEvent.click(await screen.findByRole('button', { name: 'Deactivate' }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Deactivate' }));

    expect(setTenantActive).toHaveBeenCalledWith('t-1', false);
    expect(await screen.findByText('This tenant is deactivated')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Activate' })).toBeInTheDocument();
  });

  it('highlights a failed SMS and resends after confirmation', async () => {
    vi.mocked(fetchTenant).mockResolvedValue(
      tenantDetail({
        admin: {
          ...tenantDetail().admin!,
          lastSms: {
            status: 'FAILED',
            purpose: 'ACCOUNT_CREDENTIALS',
            attempts: 1,
            createdAt: '2026-12-15T10:00:00Z',
            error: 'Arkesel returned HTTP 401: invalid key',
          },
        },
      }),
    );
    vi.mocked(resendCredentials).mockResolvedValue(tenantDetail());
    renderPage();

    expect(await screen.findByText('SMS failed – login details not delivered')).toBeInTheDocument();
    expect(screen.getByText('Arkesel returned HTTP 401: invalid key')).toBeInTheDocument();

    await userEvent.click(screen.getAllByRole('button', { name: 'Resend login details' })[0]!);
    const dialog = screen.getByRole('alertdialog');
    expect(dialog).toHaveTextContent('+233200000001');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Send' }));

    expect(resendCredentials).toHaveBeenCalledWith('t-1');
    expect(await screen.findByText('SMS sent')).toBeInTheDocument();
    expect(screen.queryByText('SMS failed – login details not delivered')).not.toBeInTheDocument();
  });
});
