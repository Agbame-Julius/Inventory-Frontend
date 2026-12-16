import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmDialog } from './ConfirmDialog';

describe('ConfirmDialog', () => {
  it('focuses Cancel, closes on Escape and confirms only on the confirm button', async () => {
    const onCancel = vi.fn();
    const onConfirm = vi.fn();
    render(
      <ConfirmDialog open title="Delete it?" confirmLabel="Delete" tone="danger" onCancel={onCancel} onConfirm={onConfirm}>
        This cannot be undone.
      </ConfirmDialog>,
    );

    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    expect(onCancel).toHaveBeenCalledTimes(1);

    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('renders nothing when closed', () => {
    render(
      <ConfirmDialog open={false} title="Hidden" confirmLabel="OK" onCancel={vi.fn()} onConfirm={vi.fn()}>
        x
      </ConfirmDialog>,
    );
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });
});
