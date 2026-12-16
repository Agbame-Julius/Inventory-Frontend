import { Link } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { formatDateTime, formatQuantity } from '../../lib/format';
import type { MovementType, StockMovement } from './api';

const LABELS: Record<MovementType, { label: string; tone: 'green' | 'blue' | 'amber' | 'gray' | 'red' }> = {
  OPENING_BALANCE: { label: 'Opening stock', tone: 'gray' },
  PURCHASE: { label: 'Purchase', tone: 'green' },
  PURCHASE_VOID: { label: 'Purchase voided', tone: 'red' },
  SALE: { label: 'Sale', tone: 'blue' },
  SALE_VOID: { label: 'Sale voided', tone: 'gray' },
  ADJUSTMENT: { label: 'Adjustment', tone: 'amber' },
  RESTOCK: { label: 'Restock (old)', tone: 'green' },
  RETURN: { label: 'Return (old)', tone: 'gray' },
};

/** Stock ledger rows; {@code showProduct} adds the product name (for the business-wide ledger). */
export function MovementList({ movements, showProduct = false }: { movements: StockMovement[]; showProduct?: boolean }) {
  return (
    <ul className="divide-y divide-slate-100 text-sm">
      {movements.map((m) => {
        const change = Number(m.quantityChange);
        return (
          <li key={m.id} className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={LABELS[m.type].tone}>{LABELS[m.type].label}</Badge>
                {showProduct && <span className="truncate font-medium text-slate-900">{m.productName}</span>}
              </div>
              <p className="mt-1 text-slate-500">
                {formatDateTime(m.createdAt)}
                {m.createdByName ? ` · ${m.createdByName}` : ''}
              </p>
              {m.reason && <p className="mt-0.5 text-slate-600">{m.reason}</p>}
              {m.saleId && (
                <Link to={`/sales/${m.saleId}`} className="mt-0.5 inline-block font-medium text-brand-700 hover:underline">
                  View sale
                </Link>
              )}
              {m.purchaseId && (
                <Link
                  to={`/purchases/${m.purchaseId}`}
                  className="mt-0.5 inline-block font-medium text-brand-700 hover:underline"
                >
                  Invoice {m.invoiceNumber}
                </Link>
              )}
            </div>
            <div className="text-right tabular-nums">
              <p className={`font-medium ${change < 0 ? 'text-red-700' : 'text-emerald-700'}`}>
                {change > 0 ? '+' : ''}
                {formatQuantity(change)}
              </p>
              <p className="text-slate-500">→ {formatQuantity(m.quantityAfter, m.unit)}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
