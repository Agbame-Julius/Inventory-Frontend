import { describe, expect, it } from 'vitest';
import { addDays, periodRange, todayIn } from './dates';

describe('dates', () => {
  // Tuesday 15 December 2026, 23:30 UTC
  const now = new Date('2026-12-15T23:30:00Z');

  it("uses the business's time zone for today", () => {
    expect(todayIn('Africa/Accra', now)).toBe('2026-12-15');
    expect(todayIn('Asia/Tokyo', now)).toBe('2026-12-16');
    expect(todayIn('America/Los_Angeles', now)).toBe('2026-12-15');
  });

  it('builds period ranges with weeks starting on Monday', () => {
    expect(periodRange('today', 'Africa/Accra', now)).toEqual({ from: '2026-12-15', to: '2026-12-15' });
    expect(periodRange('yesterday', 'Africa/Accra', now)).toEqual({ from: '2026-12-14', to: '2026-12-14' });
    expect(periodRange('week', 'Africa/Accra', now)).toEqual({ from: '2026-12-14', to: '2026-12-15' });
    expect(periodRange('month', 'Africa/Accra', now)).toEqual({ from: '2026-12-01', to: '2026-12-15' });
    expect(periodRange('last30', 'Africa/Accra', now)).toEqual({ from: '2026-11-16', to: '2026-12-15' });
  });

  it('adds days across month and year ends', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
});
