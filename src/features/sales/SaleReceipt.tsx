import { Alert } from '../../components/ui/Alert';
import { formatDateTime, formatMoney, formatQuantity } from '../../lib/format';
import { useAuth } from '../auth/AuthContext';
import { PAYMENT_LABELS, type Sale } from './api';
import { SaleStatusBadge } from './SaleStatusBadge';

/**
 * A sale as a receipt. Cost and profit are shown only when the API sent them
 * (tenant admin); sales persons never receive them.
 */
export function SaleReceipt({ sale }: { sale: Sale }) {
  const { user } = useAuth();
  const currency = user?.currencyCode;
  const zone = user?.tenantTimezone;
  const showCost = sale.totalCost !== undefined && sale.totalCost !== null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          {user?.tenantName && <p className="text-sm text-slate-500">{user.tenantName}</p>}
          <p className="text-xl font-semibold text-slate-900">Sale #{sale.saleNumber}</p>
          <p className="text-sm text-slate-500">
            {formatDateTime(sale.soldAt, zone)} · {sale.salesPersonName}
          </p>
        </div>
        <SaleStatusBadge status={sale.status} />
      </div>

      {sale.status === 'VOIDED' && (
        <Alert tone="warning" title="This sale was voided">
          {sale.voidedByName} · {formatDateTime(sale.voidedAt, zone)}
          {sale.voidReason && <p className="mt-1">Reason: {sale.voidReason}</p>}
          <p className="mt-1">The stock was returned and it is not counted in totals.</p>
        </Alert>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
              <th className="py-2 pr-3 font-medium">Item</th>
              <th className="py-2 pr-3 text-right font-medium">Qty</th>
              <th className="py-2 pr-3 text-right font-medium">Price</th>
              {showCost && <th className="py-2 pr-3 text-right font-medium">Cost</th>}
              <th className="py-2 text-right font-medium">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {sale.items.map((item) => (
              <tr key={item.productId}>
                <td className="py-2 pr-3">
                  <p className="font-medium text-slate-900">{item.productName}</p>
                  <p className="text-xs text-slate-500">{item.sku}</p>
                </td>
                <td className="py-2 pr-3 text-right tabular-nums">{formatQuantity(item.quantity, item.unit)}</td>
                <td className="py-2 pr-3 text-right tabular-nums">{formatMoney(item.unitPrice, currency)}</td>
                {showCost && (
                  <td className="py-2 pr-3 text-right tabular-nums text-slate-500">{formatMoney(item.lineCost, currency)}</td>
                )}
                <td className="py-2 text-right font-medium tabular-nums">{formatMoney(item.lineTotal, currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <dl className="space-y-1 border-t border-slate-200 pt-3 text-sm">
        <div className="flex justify-between text-base font-semibold text-slate-900">
          <dt>Total</dt>
          <dd className="tabular-nums">{formatMoney(sale.totalAmount, currency)}</dd>
        </div>
        {showCost && (
          <>
            <div className="flex justify-between text-slate-500">
              <dt>Cost</dt>
              <dd className="tabular-nums">{formatMoney(sale.totalCost, currency)}</dd>
            </div>
            <div className="flex justify-between text-slate-700">
              <dt>Profit</dt>
              <dd className="tabular-nums">{formatMoney(sale.totalProfit, currency)}</dd>
            </div>
          </>
        )}
        <div className="flex justify-between text-slate-500">
          <dt>Paid by</dt>
          <dd>{PAYMENT_LABELS[sale.paymentMethod]}</dd>
        </div>
      </dl>

      {sale.notes && <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">Note: {sale.notes}</p>}
    </div>
  );
}
