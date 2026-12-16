import { Link } from 'react-router-dom';
import { formatDateTime, formatMoney } from '../../lib/format';
import { useAuth } from '../auth/AuthContext';
import { PAYMENT_LABELS, type SaleListItem } from './api';
import { SaleStatusBadge } from './SaleStatusBadge';

/**
 * Sales as rows linking to their receipt. The seller and profit columns
 * appear for the admin (profit is only sent to the admin anyway).
 */
export function SalesList({ sales, linkPrefix, showSeller }: { sales: SaleListItem[]; linkPrefix: string; showSeller: boolean }) {
  const { user } = useAuth();
  const currency = user?.currencyCode;
  const zone = user?.tenantTimezone;
  return (
    <ul className="divide-y divide-slate-100" aria-label="Sales">
      {sales.map((sale) => {
        const voided = sale.status === 'VOIDED';
        return (
          <li key={sale.id}>
            <Link
              to={`${linkPrefix}/${sale.id}`}
              className="flex items-center justify-between gap-4 rounded-lg px-2 py-3 hover:bg-slate-50"
            >
              <div className="min-w-0">
                <p className="font-medium text-slate-900">
                  Sale #{sale.saleNumber}
                  {voided && (
                    <span className="ml-2 align-middle">
                      <SaleStatusBadge status={sale.status} />
                    </span>
                  )}
                </p>
                <p className="truncate text-sm text-slate-500">
                  {formatDateTime(sale.soldAt, zone)} · {PAYMENT_LABELS[sale.paymentMethod]} · {sale.lineCount}{' '}
                  {sale.lineCount === 1 ? 'item' : 'items'}
                  {showSeller && ` · ${sale.salesPersonName}`}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className={`font-semibold tabular-nums ${voided ? 'text-slate-400 line-through' : 'text-slate-900'}`}>
                  {formatMoney(sale.totalAmount, currency)}
                </p>
                {sale.totalProfit !== undefined && sale.totalProfit !== null && !voided && (
                  <p className="text-xs tabular-nums text-slate-500">profit {formatMoney(sale.totalProfit, currency)}</p>
                )}
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
