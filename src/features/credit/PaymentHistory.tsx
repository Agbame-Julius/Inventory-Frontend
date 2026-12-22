import { Undo2 } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { MoneyText } from '../../components/ui/MoneyText';
import { formatDate, formatDateTime } from '../../lib/format';
import { cn } from '../../lib/cn';
import { DEBT_PAYMENT_LABELS, type Payment } from './api';

/** Payments and reversals, oldest first. The admin can reverse a payment that still stands. */
export function PaymentHistory({
  payments,
  canReverse,
  onReverse,
  timeZone,
}: {
  payments: Payment[];
  canReverse: boolean;
  onReverse: (payment: Payment) => void;
  timeZone?: string;
}) {
  if (payments.length === 0) {
    return <p className="text-sm text-muted-foreground">No payments yet.</p>;
  }
  return (
    <ol className="divide-y divide-border" aria-label="Payment history">
      {payments.map((p) => {
        const reversal = p.kind === 'REVERSAL';
        return (
          <li key={p.id} className="flex items-start justify-between gap-3 py-3">
            <div className="min-w-0 text-sm">
              <p className={cn('font-medium', p.reversed && 'text-muted-foreground line-through')}>
                {reversal ? 'Reversal' : DEBT_PAYMENT_LABELS[p.method]} · {formatDate(p.paidOn)}
              </p>
              <p className="text-xs text-muted-foreground">
                Recorded by {p.recordedByName} · {formatDateTime(p.createdAt, timeZone)}
                {p.reversed && ' · reversed'}
              </p>
              {p.note && <p className="mt-1 text-xs text-muted-foreground">{reversal ? `Reason: ${p.note}` : p.note}</p>}
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <MoneyText value={p.amount} tone={reversal ? 'danger' : 'default'} strike={p.reversed} className="text-sm font-medium" />
              {canReverse && !reversal && !p.reversed && (
                <Button variant="ghost" size="sm" onClick={() => onReverse(p)} aria-label={`Reverse the payment of ${formatDate(p.paidOn)}`}>
                  <Undo2 aria-hidden />
                  <span className="hidden sm:inline">Reverse</span>
                </Button>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
