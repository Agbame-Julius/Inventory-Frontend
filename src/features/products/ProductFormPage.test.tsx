import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RouteObject } from 'react-router-dom';
import { ApiError } from '../../lib/api/http';
import { product } from '../../test/fixtures';
import { makeAuth, makeUser, renderWithAuth } from '../../test/renderWithAuth';
import { fetchCategories, fetchProduct, updateProduct } from './api';
import { ProductFormPage } from './ProductFormPage';

vi.mock('./api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./api')>()),
  fetchCategories: vi.fn(),
  fetchProduct: vi.fn(),
  updateProduct: vi.fn(),
  createCategory: vi.fn(),
}));

const routes: RouteObject[] = [
  { path: '/products/:productId/edit', element: <ProductFormPage /> },
  { path: '/products/:productId', element: <p>product page</p> },
];

const auth = makeAuth({ status: 'authenticated', user: makeUser({ currencyCode: 'GHS' }) });

describe('ProductFormPage', () => {
  beforeEach(() => {
    vi.mocked(fetchCategories).mockResolvedValue([
      { id: 'c-1', name: 'Beverages' },
      { id: 'c-2', name: 'Household' },
    ]);
    vi.mocked(fetchProduct).mockResolvedValue(product());
    vi.mocked(updateProduct).mockReset();
  });

  it('edits only the name, category, unit and active flag; prices and stock are read-only', async () => {
    vi.mocked(updateProduct).mockResolvedValue(product({ name: 'Cola 500ml' }));
    const { router } = renderWithAuth(routes, '/products/p-1/edit', auth);
    const user = userEvent.setup();

    const name = await screen.findByDisplayValue('Cola Soda 500ml');
    expect(screen.getByText('SKU BEV-001')).toBeInTheDocument();
    expect(screen.queryByLabelText('Cost price')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Selling price')).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/stock/i)).not.toBeInTheDocument();
    expect(screen.getByText('12 pcs')).toBeInTheDocument();
    expect(screen.getByText(/change with each purchase/)).toBeInTheDocument();

    await user.clear(name);
    await user.type(name, 'Cola 500ml');
    await screen.findByRole('option', { name: 'Household' });
    await user.selectOptions(screen.getByLabelText('Category'), 'c-2');
    await user.click(screen.getByLabelText('Available for sale'));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await screen.findByText('product page');
    expect(router.state.location.pathname).toBe('/products/p-1');
    expect(updateProduct).toHaveBeenCalledWith('p-1', {
      name: 'Cola 500ml',
      categoryId: 'c-2',
      unit: 'pcs',
      active: false,
      version: 3,
    });
  });

  it('shows a name clash next to the name and explains a conflict', async () => {
    vi.mocked(updateProduct).mockRejectedValueOnce(
      new ApiError(400, 'Request validation failed', 'VALIDATION_FAILED', { name: 'Another product already has this name' }),
    );
    vi.mocked(updateProduct).mockRejectedValueOnce(new ApiError(409, 'changed', 'CONCURRENT_UPDATE'));
    renderWithAuth(routes, '/products/p-1/edit', auth);
    const user = userEvent.setup();

    await screen.findByDisplayValue('Cola Soda 500ml');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Another product already has this name')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Someone else changed this product');
  });
});
