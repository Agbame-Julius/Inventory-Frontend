import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { MoneyText } from '../../components/ui/MoneyText';
import { formatDateTime } from '../../lib/format';
import { useAuth } from '../auth/AuthContext';
import { PAYMENT_LABELS, type SaleListItem } from './api';
import { SaleRowBadge } from './SaleStatusBadge';

/** Sales as tappable rows linking to their receipt (a seller's own sales). */
export function SalesList({ sales, linkPrefix, showSeller }: { sales: SaleListItem[]; linkPrefix: string; showSeller: boolean }) {
  const { user } = useAuth();
  const zone = user?.tenantTimezone;
  return (
    <ul className="divide-y divide-border" aria-label="Sales">
      {sales.map((sale) => {
        const voided = sale.status === 'VOIDED';
        const showBadge = voided || sale.paymentMethod === 'CREDIT';
        return (
          <li key={sale.id}>
            <Link
              to={`${linkPrefix}/${sale.id}`}
              className="flex min-h-16 items-center justify-between gap-3 rounded-lg px-2 py-3 hover:bg-accent/60"
            >
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 font-medium text-foreground">
                  Sale #{sale.saleNumber}
                  {showBadge && <SaleRowBadge sale={sale} />}
                </p>
                <p className="truncate text-sm text-muted-foreground">
                  {formatDateTime(sale.soldAt, zone)} · {PAYMENT_LABELS[sale.paymentMethod]} · {sale.lineCount}{' '}
                  {sale.lineCount === 1 ? 'item' : 'items'}
                  {showSeller && ` · ${sale.salesPersonName}`}
                </p>
                {sale.customerName && <p className="truncate text-sm text-foreground">{sale.customerName}</p>}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <div className="text-right">
                  <MoneyText value={sale.totalAmount} strike={voided} className="font-semibold" />
                  {sale.paymentMethod === 'CREDIT' && !voided && Number(sale.balance) > 0 && (
                    <p className="text-xs text-danger">
                      <MoneyText value={sale.balance} /> owed
                    </p>
                  )}
                </div>
                <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
