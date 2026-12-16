import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RouteObject } from 'react-router-dom';
import { ApiError } from '../../lib/api/http';
import { purchase } from '../../test/fixtures';
import { makeAuth, makeUser, renderWithAuth } from '../../test/renderWithAuth';
import { fetchPurchase, voidPurchase } from './api';
import { PurchaseDetailPage } from './PurchaseDetailPage';

vi.mock('./api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./api')>()),
  fetchPurchase: vi.fn(),
  voidPurchase: vi.fn(),
}));

const routes: RouteObject[] = [{ path: '/purchases/:purchaseId', element: <PurchaseDetailPage /> }];
const auth = makeAuth({ status: 'authenticated', user: makeUser({ currencyCode: 'GHS' }) });

describe('PurchaseDetailPage', () => {
  beforeEach(() => {
    vi.mocked(fetchPurchase).mockResolvedValue(purchase());
    vi.mocked(voidPurchase).mockReset();
  });

  it('shows the lines with the prices they replaced', async () => {
    renderWithAuth(routes, '/purchases/pu-1', auth);
    expect(await screen.findByRole('heading', { name: 'Invoice INV-77' })).toBeInTheDocument();
    expect(screen.getByText('New product')).toBeInTheDocument();
    expect(screen.getByText(/Was .*4\.50 \/ .*7\.00/)).toBeInTheDocument();
    expect(screen.getByText(/120\.00/)).toBeInTheDocument();
  });

  it('voids with a reason and warns that prices are not reverted', async () => {
    const voided = purchase({ status: 'VOIDED', voidReason: 'Entered twice', voidedByName: 'Ama Mensah' });
    vi.mocked(voidPurchase)
      .mockRejectedValueOnce(
        new ApiError(409, "This purchase can't be voided: some of its stock has already been sold", 'VOID_WOULD_GO_NEGATIVE'),
      )
      .mockImplementationOnce(async () => {
        // From now on the server returns the voided purchase
        vi.mocked(fetchPurchase).mockResolvedValue(voided);
        return voided;
      });
    renderWithAuth(routes, '/purchases/pu-1', auth);
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Void purchase' }));
    expect(screen.getByText('Prices are not changed back')).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: 'Void purchase' }).at(-1)!);
    expect(screen.getByText('Give a reason for voiding this purchase')).toBeInTheDocument();
    expect(voidPurchase).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText('Reason'), 'Entered twice');
    await user.click(screen.getAllByRole('button', { name: 'Void purchase' }).at(-1)!);
    expect(await screen.findByText(/already been sold/)).toBeInTheDocument();

    await user.click(screen.getAllByRole('button', { name: 'Void purchase' }).at(-1)!);
    expect(await screen.findByText('This purchase was voided')).toBeInTheDocument();
    expect(voidPurchase).toHaveBeenLastCalledWith('pu-1', 'Entered twice');
    expect(screen.queryByRole('button', { name: 'Void purchase' })).not.toBeInTheDocument();
  });
});
