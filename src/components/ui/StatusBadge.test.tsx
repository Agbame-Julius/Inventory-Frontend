import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { debtStatus, StatusBadge } from './StatusBadge';

describe('StatusBadge', () => {
  it('shows overdue only while something is still owed', () => {
    expect(debtStatus('OUTSTANDING', true)).toBe('OVERDUE');
    expect(debtStatus('PARTIALLY_PAID', true)).toBe('OVERDUE');
    expect(debtStatus('PAID', true)).toBe('PAID');
    expect(debtStatus('PARTIALLY_PAID', false)).toBe('PARTIALLY_PAID');
  });

  it('carries a word as well as a colour', () => {
    render(<StatusBadge status="PARTIALLY_PAID" />);
    expect(screen.getByText('Part paid')).toBeInTheDocument();
  });
});
