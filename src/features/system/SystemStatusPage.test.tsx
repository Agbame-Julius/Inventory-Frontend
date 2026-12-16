import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../lib/api/http';
import { renderWithProviders } from '../../test/renderWithProviders';
import { fetchPing } from './api';
import { SystemStatusPage } from './SystemStatusPage';

vi.mock('./api', () => ({ fetchPing: vi.fn() }));
const mockedFetchPing = vi.mocked(fetchPing);

describe('SystemStatusPage', () => {
  beforeEach(() => {
    mockedFetchPing.mockReset();
  });

  it('shows the API status when the backend responds', async () => {
    mockedFetchPing.mockResolvedValue({
      status: 'UP',
      service: 'inventory-backend',
      version: '0.1.0',
      serverTime: '2026-12-15T10:00:00Z',
    });

    renderWithProviders(<SystemStatusPage />);

    expect(screen.getByRole('status')).toHaveTextContent('Checking API');
    expect(await screen.findByText('UP')).toBeInTheDocument();
    expect(screen.getByText('0.1.0')).toBeInTheDocument();
  });

  it('shows an error with a working retry button when the backend is down', async () => {
    mockedFetchPing.mockRejectedValueOnce(new ApiError(0, 'Cannot reach the server.'));
    mockedFetchPing.mockResolvedValueOnce({
      status: 'UP',
      service: 'inventory-backend',
      version: '0.1.0',
      serverTime: '2026-12-15T10:00:00Z',
    });

    renderWithProviders(<SystemStatusPage />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reach the server.');
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('UP')).toBeInTheDocument();
  });
});
