import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RouteObject } from 'react-router-dom';
import { ApiError } from '../../lib/api/http';
import { tenantDetail } from '../../test/fixtures';
import { makeAuth, makeUser, renderWithAuth } from '../../test/renderWithAuth';
import { createTenant } from './api';
import { CreateTenantPage } from './CreateTenantPage';

vi.mock('./api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./api')>()),
  createTenant: vi.fn(),
}));
const mockedCreate = vi.mocked(createTenant);

const routes: RouteObject[] = [
  { path: '/admin/tenants/new', element: <CreateTenantPage /> },
  { path: '/admin/tenants/:tenantId', element: <p>tenant detail page</p> },
];

function renderPage() {
  return renderWithAuth(
    routes,
    '/admin/tenants/new',
    makeAuth({ status: 'authenticated', user: makeUser({ role: 'SUPER_ADMIN' }) }),
  );
}

async function fillValidForm() {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Business name'), 'Kumasi Fresh Foods');
  await user.type(screen.getByLabelText('Business address'), '5 Adum Road, Kumasi');
  await user.type(screen.getByLabelText('Contact person name'), 'Kwabena Osei');
  await user.type(screen.getByLabelText('Contact phone'), '0300000000');
  await user.type(screen.getByLabelText('Contact email'), 'contact@kff.test');
  await user.type(screen.getByLabelText('Admin name'), 'Abena Osei');
  await user.type(screen.getByLabelText('Admin phone'), '024 000 0101');
  return user;
}

describe('CreateTenantPage', () => {
  beforeEach(() => {
    mockedCreate.mockReset();
  });

  it('validates required fields in the browser', async () => {
    renderPage();
    await userEvent.click(screen.getByRole('button', { name: 'Create tenant' }));

    expect(await screen.findByText('Enter the business name')).toBeInTheDocument();
    expect(screen.getByText("Enter the admin's name")).toBeInTheDocument();
    expect(mockedCreate).not.toHaveBeenCalled();
  });

  it('creates the tenant, leaving optional fields out, and opens its page', async () => {
    mockedCreate.mockResolvedValue(tenantDetail({ id: 't-9', name: 'Kumasi Fresh Foods' }));
    const { router } = renderPage();

    const user = await fillValidForm();
    await user.click(screen.getByRole('button', { name: 'Create tenant' }));

    expect(await screen.findByText('tenant detail page')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/admin/tenants/t-9');
    const input = mockedCreate.mock.calls[0]![0];
    expect(input).toMatchObject({ businessName: 'Kumasi Fresh Foods', adminPhone: '024 000 0101' });
    expect(input.adminEmail).toBeUndefined();
    expect(input.currencyCode).toBeUndefined();
  });

  it('shows server field errors next to the field', async () => {
    mockedCreate.mockImplementation(async () => {
      throw new ApiError(409, 'The tenant admin phone or email is already in use', 'LOGIN_ALREADY_IN_USE', {
        adminPhone: 'This phone number is already used by another account',
      });
    });
    renderPage();

    const user = await fillValidForm();
    await user.click(screen.getByRole('button', { name: 'Create tenant' }));

    expect(await screen.findByText('This phone number is already used by another account')).toBeInTheDocument();
  });
});
