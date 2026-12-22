import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../test/renderWithProviders';
import { adjustInventory } from '../products/api';
import { InventoryAdjustDialog } from './InventoryAdjustDialog';

vi.mock('../products/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../products/api')>()),
  adjustInventory: vi.fn(),
}));

const cola = { id: 'p-1', name: 'Cola Soda 500ml', unit: 'pcs', stockQuantity: 12 };

describe('InventoryAdjustDialog', () => {
  beforeEach(() => {
    vi.mocked(adjustInventory).mockReset();
  });

  it('requires a reason and refuses to remove more than is in stock', async () => {
    renderWithProviders(<InventoryAdjustDialog product={cola} onClose={vi.fn()} onSaved={vi.fn()} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Change (pcs)'), '-20');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Only 12 pcs in stock')).toBeInTheDocument();
    expect(screen.getByText('Give a reason for this change')).toBeInTheDocument();
    expect(adjustInventory).not.toHaveBeenCalled();
  });

  it('records a signed change with its reason and shows the stock after', async () => {
    const result = { productId: 'p-1', productName: 'Cola Soda 500ml', unit: 'pcs', quantityChange: -2, stockQuantity: 10 };
    vi.mocked(adjustInventory).mockResolvedValue(result);
    const onSaved = vi.fn();
    renderWithProviders(<InventoryAdjustDialog product={cola} onClose={vi.fn()} onSaved={onSaved} />);
    const user = userEvent.setup();

    expect(screen.getByText(/purchase/)).toBeInTheDocument();
    await user.type(screen.getByLabelText('Change (pcs)'), '-2');
    expect(screen.getByText('Stock after: 10 pcs')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Reason'), 'Two broken');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await vi.waitFor(() => expect(onSaved).toHaveBeenCalledWith(result));
    expect(adjustInventory).toHaveBeenCalledWith('p-1', '-2', 'Two broken');
  });

  it('rejects decimals for counted units', async () => {
    renderWithProviders(<InventoryAdjustDialog product={cola} onClose={vi.fn()} onSaved={vi.fn()} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Change (pcs)'), '1.5');
    await user.type(screen.getByLabelText('Reason'), 'Count');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Enter a whole number of pcs')).toBeInTheDocument();
  });
});
