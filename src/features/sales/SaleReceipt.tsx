import { Alert } from '../../components/ui/Alert';
import { MoneyText } from '../../components/ui/MoneyText';
import { formatDate, formatDateTime, formatQuantity } from '../../lib/format';
import { useAuth } from '../auth/AuthContext';
import { PAYMENT_LABELS, type Sale } from './api';
import { SaleRowBadge } from './SaleStatusBadge';

/**
 * A sale as a receipt (also what is printed). Cost and profit are shown only
 * when the API sent them (tenant admin); sales persons never receive them.
 */
export function SaleReceipt({ sale }: { sale: Sale }) {
  const { user } = useAuth();
  const zone = user?.tenantTimezone;
  const showCost = sale.totalCost !== undefined && sale.totalCost !== null;
  const credit = sale.paymentMethod === 'CREDIT';

  return (
    <div className="space-y-5 print:text-[12px]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          {user?.tenantName && <p className="text-sm font-medium text-muted-foreground">{user.tenantName}</p>}
          <p className="text-xl font-semibold text-foreground">Sale #{sale.saleNumber}</p>
          <p className="text-sm text-muted-foreground">
            {formatDateTime(sale.soldAt, zone)} · Served by {sale.salesPersonName}
          </p>
        </div>
        <SaleRowBadge sale={sale} />
      </div>

      {credit && sale.customer && (
        <dl className="grid grid-cols-2 gap-3 rounded-lg border border-border p-3 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs text-muted-foreground">Customer</dt>
            <dd className="font-medium">{sale.customer.name}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Phone</dt>
            <dd className="tabular-nums">{sale.customer.phone}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Due</dt>
            <dd className={sale.overdue ? 'font-medium text-danger' : undefined}>
              {sale.dueDate ? formatDate(sale.dueDate) : 'No due date'}
            </dd>
          </div>
        </dl>
      )}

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
            <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
              <th className="py-2 pr-3 font-medium">Item</th>
              <th className="py-2 pr-3 text-right font-medium">Qty</th>
              <th className="py-2 pr-3 text-right font-medium">Price</th>
              {showCost && <th className="py-2 pr-3 text-right font-medium print:hidden">Cost</th>}
              <th className="py-2 text-right font-medium">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {sale.items.map((item) => (
              <tr key={item.productId}>
                <td className="py-2 pr-3">
                  <p className="font-medium text-foreground">{item.productName}</p>
                  <p className="text-xs text-muted-foreground">{item.sku}</p>
                </td>
                <td className="py-2 pr-3 text-right tabular-nums">{formatQuantity(item.quantity, item.unit)}</td>
                <td className="py-2 pr-3 text-right">
                  <MoneyText value={item.unitPrice} />
                </td>
                {showCost && (
                  <td className="py-2 pr-3 text-right print:hidden">
                    <MoneyText value={item.lineCost} tone="muted" />
                  </td>
                )}
                <td className="py-2 text-right font-medium">
                  <MoneyText value={item.lineTotal} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <dl className="space-y-1.5 border-t border-border pt-3 text-sm">
        <div className="flex justify-between text-base font-semibold text-foreground">
          <dt>Total</dt>
          <dd>
            <MoneyText value={sale.totalAmount} />
          </dd>
        </div>
        {showCost && (
          <div className="space-y-1.5 print:hidden">
            <div className="flex justify-between text-muted-foreground">
              <dt>Cost</dt>
              <dd>
                <MoneyText value={sale.totalCost} />
              </dd>
            </div>
            <div className="flex justify-between text-foreground">
              <dt>Profit</dt>
              <dd>
                <MoneyText value={sale.totalProfit} />
              </dd>
            </div>
          </div>
        )}
        <div className="flex justify-between text-muted-foreground">
          <dt>Payment</dt>
          <dd>{credit ? 'On credit' : PAYMENT_LABELS[sale.paymentMethod]}</dd>
        </div>
        {credit && (
          <>
            <div className="flex justify-between text-muted-foreground">
              <dt>Paid so far</dt>
              <dd>
                <MoneyText value={sale.amountPaid} />
              </dd>
            </div>
            <div className="flex justify-between font-semibold text-foreground">
              <dt>Balance due</dt>
              <dd>
                <MoneyText value={sale.balance} tone={Number(sale.balance) > 0 ? 'danger' : 'success'} />
              </dd>
            </div>
          </>
        )}
      </dl>

      {sale.notes && <p className="rounded-lg bg-muted/60 p-3 text-sm text-muted-foreground">Note: {sale.notes}</p>}
      <p className="hidden text-center text-xs text-muted-foreground print:block">Thank you for your purchase.</p>
    </div>
  );
}
