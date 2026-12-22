import { formatMoney } from '../../lib/format';
import { cn } from '../../lib/cn';
import { useContext } from 'react';
import { AuthContext } from '../../features/auth/AuthContext';

/**
 * An amount in the business's currency, with tabular figures so columns line
 * up. {@code tone}: colour a balance (danger for money owed, muted for zero).
 */
export function MoneyText({
  value,
  currency,
  tone,
  strike = false,
  className,
}: {
  value: number | string | null | undefined;
  /** Defaults to the signed-in user's business currency. */
  currency?: string;
  tone?: 'default' | 'muted' | 'danger' | 'success';
  strike?: boolean;
  className?: string;
}) {
  const user = useContext(AuthContext)?.user;
  return (
    <span
      className={cn(
        'whitespace-nowrap tabular-nums',
        tone === 'muted' && 'text-muted-foreground',
        tone === 'danger' && 'text-danger',
        tone === 'success' && 'text-success',
        strike && 'text-muted-foreground line-through',
        className,
      )}
    >
      {formatMoney(value, currency ?? user?.currencyCode)}
    </span>
  );
}
