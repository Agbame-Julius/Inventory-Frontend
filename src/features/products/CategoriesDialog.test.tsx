import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../test/renderWithProviders';
import { archiveCategory, fetchAllCategories, renameCategory } from './api';
import { CategoriesDialog } from './CategoriesDialog';

vi.mock('./api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./api')>()),
  fetchAllCategories: vi.fn(),
  renameCategory: vi.fn(),
  archiveCategory: vi.fn(),
  restoreCategory: vi.fn(),
  createCategory: vi.fn(),
}));

describe('CategoriesDialog', () => {
  beforeEach(() => {
    vi.mocked(renameCategory).mockReset();
    vi.mocked(fetchAllCategories).mockResolvedValue([
      { id: 'c-1', name: 'Beverages', archived: false, productCount: 4, activeProductCount: 3 },
      { id: 'c-2', name: 'Snacks', archived: false, productCount: 0, activeProductCount: 0 },
      { id: 'c-3', name: 'Old stuff', archived: true, productCount: 1, activeProductCount: 0 },
    ]);
  });

  it('refuses a rename to another category name in any case, and only archives unused ones', async () => {
    renderWithProviders(<CategoriesDialog open onClose={() => {}} />);
    const user = userEvent.setup();
    const list = await screen.findByRole('list', { name: 'Categories' });
    expect(within(list).queryByText('Old stuff')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Archive Beverages' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Rename Snacks' }));
    const input = screen.getByLabelText('New name for Snacks');
    await user.clear(input);
    await user.type(input, '  BEVERAGES {Enter}');
    expect(screen.getByText('A category with this name already exists')).toBeInTheDocument();
    expect(renameCategory).not.toHaveBeenCalled();

    vi.mocked(archiveCategory).mockResolvedValue({ id: 'c-2', name: 'Snacks', archived: true });
    await user.click(screen.getByRole('button', { name: 'Cancel renaming' }));
    await user.click(screen.getByRole('button', { name: 'Archive Snacks' }));
    expect(archiveCategory).toHaveBeenCalledWith('c-2');

    await user.click(screen.getByRole('button', { name: 'Show archived (1)' }));
    expect(within(list).getByText('Old stuff')).toBeInTheDocument();
  });
});
