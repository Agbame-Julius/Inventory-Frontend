import { useState, type ReactNode } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  HandCoins,
  PiggyBank,
  ReceiptText,
  ShoppingCart,
  TrendingUp,
  Truck,
} from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { DateRangePicker, type RangeValue } from '../../components/ui/DateRangePicker';
import { MoneyText } from '../../components/ui/MoneyText';
import { SkeletonCards } from '../../components/ui/Skeleton';
import { change, StatCard } from '../../components/ui/StatCard';
import { ErrorState, PageHeader } from '../../components/ui/States';
import { SegmentedControl } from '../../components/ui/Tabs';
import { periodRange, todayIn } from '../../lib/dates';
import { formatMoney, formatNumber, formatQuantity } from '../../lib/format';
import { useAuth } from '../auth/AuthContext';
import { PAYMENT_LABELS } from '../sales/api';
import { fetchDashboard, reportKeys, type DashboardReport, type ProductPerformance } from './api';
import { TrendChart } from './TrendChart';

/** Tenant admin home: how the business is doing over a period, and what is owed both ways. */
export function DashboardPage() {
  const { user } = useAuth();
  const zone = user?.tenantTimezone;
  const today = todayIn(zone);
  const [period, setPeriod] = useState<RangeValue>({ choice: 'today', range: periodRange('today', zone) });
  const range = period.range ?? { from: today, to: today };

  const report = useQuery({
    queryKey: reportKeys.dashboard(range.from, range.to),
    queryFn: () => fetchDashboard(range.from, range.to),
    placeholderData: keepPreviousData,
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        description={user?.tenantName}
        actions={
          <>
            <DateRangePicker
              value={period}
              onChange={setPeriod}
              options={['today', 'yesterday', 'week', 'month', 'last30']}
              today={today}
              timeZone={zone}
            />
            <Button asChild>
              <Link to="/sell">
                <ShoppingCart aria-hidden />
                New sale
              </Link>
            </Button>
          </>
        }
      />

      {report.isPending && <SkeletonCards count={6} />}
      {report.isError && <ErrorState error={report.error} onRetry={() => void report.refetch()} />}
      {report.data && <DashboardBody report={report.data} />}
    </div>
  );
}

function DashboardBody({ report }: { report: DashboardReport }) {
  const { totals, previous, receivables, payables } = report;
  const { user } = useAuth();
  const currency = user?.currencyCode;
  const money = (v: number) => formatMoney(v, currency);
  const margin = Number(totals.revenue) > 0 ? (Number(totals.profit) / Number(totals.revenue)) * 100 : null;
  const salesLink = (extra = '') => `/sales?from=${report.from}&to=${report.to}${extra}`;
  const vs = `vs previous ${dayCount(report)}`;

  return (
    <>
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          label="Revenue"
          icon={TrendingUp}
          value={money(totals.revenue)}
          trend={{ change: change(Number(totals.revenue), Number(previous.revenue)), label: vs }}
          note={Number(totals.creditSales) > 0 ? `${money(totals.creditSales)} on credit` : undefined}
          to={salesLink()}
        />
        <StatCard
          label="Profit"
          icon={PiggyBank}
          tone="success"
          value={money(totals.profit)}
          trend={{ change: change(Number(totals.profit), Number(previous.profit)), label: vs }}
          note={margin === null ? undefined : `${margin.toFixed(1)}% margin`}
        />
        <StatCard
          label="Cash collected"
          icon={Banknote}
          value={money(totals.cashCollected)}
          trend={{ change: change(Number(totals.cashCollected), Number(previous.cashCollected)), label: vs }}
          note={Number(totals.debtsCollected) !== 0 ? `incl. ${money(totals.debtsCollected)} from debtors` : 'Sales paid at the till'}
        />
        <StatCard
          label="Outstanding credit (receivables)"
          icon={HandCoins}
          tone={Number(receivables.overdueAmount) > 0 ? 'warning' : 'default'}
          value={money(receivables.totalOutstanding)}
          note={
            Number(receivables.overdueAmount) > 0
              ? `${money(receivables.overdueAmount)} overdue · ${formatNumber(receivables.debtorCount)} debtors`
              : `${formatNumber(receivables.debtorCount)} debtors`
          }
          to="/debtors"
        />
        <StatCard
          label="Payables outstanding"
          icon={Truck}
          tone={Number(payables.overdueAmount) > 0 ? 'danger' : 'default'}
          value={money(payables.totalPayable)}
          note={
            Number(payables.overdueAmount) > 0
              ? `${money(payables.overdueAmount)} overdue · ${formatNumber(payables.supplierCount)} suppliers`
              : `${formatNumber(payables.supplierCount)} suppliers`
          }
          to="/payables"
        />
        <StatCard
          label="Transactions"
          icon={ReceiptText}
          value={formatNumber(totals.saleCount)}
          trend={{ change: change(totals.saleCount, previous.saleCount), label: vs }}
          note={
            totals.voidedCount > 0
              ? `Average ${money(totals.averageSale)} · ${formatNumber(totals.voidedCount)} voided`
              : `Average ${money(totals.averageSale)}`
          }
        />
      </dl>

      <Card title="Sales trend" description="Revenue includes credit sales on the day they were made.">
        {report.trend.length > 1 ? (
          <TrendChart trend={report.trend} granularity={report.granularity} currency={currency} />
        ) : (
          <p className="text-sm text-muted-foreground">Choose a longer period, such as this week or this month, to see the trend.</p>
        )}
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <ProductsCard report={report} salesLink={salesLink} />
        <LowStockCard report={report} />
        <CreditCard report={report} />
        <Card title="Sales per person">
          {report.salesPersons.length === 0 ? (
            <p className="text-sm text-muted-foreground">No sales persons yet.</p>
          ) : (
            <SharedBars
              rows={report.salesPersons.map((p) => ({
                key: p.userId,
                to: salesLink(`&salesPersonId=${p.userId}`),
                label: (
                  <>
                    {p.fullName}
                    {p.role === 'TENANT_ADMIN' && <span className="text-muted-foreground"> (admin)</span>}
                    {!p.active && <span className="text-muted-foreground"> (inactive)</span>}
                  </>
                ),
                detail: `${formatNumber(p.saleCount)} ${p.saleCount === 1 ? 'sale' : 'sales'} · profit ${money(p.profit)}`,
                value: Number(p.revenue),
                valueText: money(p.revenue),
              }))}
            />
          )}
        </Card>
        <Card title="Payment methods">
          {report.paymentMethods.length === 0 ? (
            <p className="text-sm text-muted-foreground">No sales in this period.</p>
          ) : (
            <SharedBars
              rows={report.paymentMethods.map((p) => ({
                key: p.paymentMethod,
                to: salesLink(`&paymentMethod=${p.paymentMethod}`),
                label: PAYMENT_LABELS[p.paymentMethod],
                detail: `${formatNumber(p.saleCount)} ${p.saleCount === 1 ? 'sale' : 'sales'}`,
                value: Number(p.revenue),
                valueText: money(p.revenue),
              }))}
            />
          )}
        </Card>
      </div>
    </>
  );
}

// ------------------------------------------------------------------ pieces

function dayCount(report: DashboardReport): string {
  const days = Math.round((Date.parse(report.to) - Date.parse(report.from)) / 86_400_000) + 1;
  return days === 1 ? 'day' : `${days} days`;
}

/** Rows with a thin bar showing each one's share of the largest value. */
function SharedBars({
  rows,
}: {
  rows: { key: string; to: string; label: ReactNode; detail: string; value: number; valueText: string }[];
}) {
  const max = Math.max(...rows.map((r) => r.value), 0);
  return (
    <ul className="space-y-1">
      {rows.map((r) => (
        <li key={r.key}>
          <Link to={r.to} className="block rounded-lg px-2 py-2 hover:bg-accent/60">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 truncate font-medium text-foreground">{r.label}</span>
              <span className="shrink-0 font-medium tabular-nums text-foreground">{r.valueText}</span>
            </div>
            <div className="mt-1.5 h-1.5 rounded-full bg-muted" aria-hidden>
              <div className="h-1.5 rounded-full bg-primary" style={{ width: max > 0 ? `${(r.value / max) * 100}%` : '0%' }} />
            </div>
            <p className="mt-1 text-xs text-muted-foreground">{r.detail}</p>
          </Link>
        </li>
      ))}
    </ul>
  );
}

type Ranking = 'top' | 'lowest';
type Measure = 'quantity' | 'revenue';

function ProductsCard({ report, salesLink }: { report: DashboardReport; salesLink: (extra?: string) => string }) {
  const [ranking, setRanking] = useState<Ranking>('top');
  const [measure, setMeasure] = useState<Measure>('quantity');
  const lists: Record<`${Ranking}-${Measure}`, ProductPerformance[]> = {
    'top-quantity': report.products.topByQuantity,
    'top-revenue': report.products.topByRevenue,
    'lowest-quantity': report.products.lowestByQuantity,
    'lowest-revenue': report.products.lowestByRevenue,
  };
  const rows = lists[`${ranking}-${measure}`];

  return (
    <Card title="Products">
      <div className="flex flex-wrap gap-3">
        <SegmentedControl<Ranking>
          label="Ranking"
          value={ranking}
          onChange={setRanking}
          options={[
            { value: 'top', label: 'Top sellers' },
            { value: 'lowest', label: 'Lowest sellers' },
          ]}
        />
        <SegmentedControl<Measure>
          label="Measure"
          value={measure}
          onChange={setMeasure}
          options={[
            { value: 'quantity', label: 'By quantity' },
            { value: 'revenue', label: 'By revenue' },
          ]}
        />
      </div>
      {ranking === 'lowest' && <p className="mt-3 text-xs text-muted-foreground">Products on sale, including those that sold nothing.</p>}
      {rows.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">No products sold in this period.</p>
      ) : (
        <ol className="mt-3 divide-y divide-border">
          {rows.map((p, i) => (
            <li key={p.productId}>
              <Link to={salesLink(`&productId=${p.productId}`)} className="flex items-center justify-between gap-3 rounded-lg px-2 py-2.5 hover:bg-accent/60">
                <span className="flex min-w-0 items-center gap-3">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium tabular-nums text-muted-foreground">
                    {i + 1}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-foreground">{p.name}</span>
                    <span className="block text-xs text-muted-foreground">
                      {p.sku} · {formatNumber(p.saleCount)} {p.saleCount === 1 ? 'sale' : 'sales'}
                    </span>
                  </span>
                </span>
                <span className="shrink-0 text-right text-sm tabular-nums">
                  <span className="block font-medium text-foreground">
                    {measure === 'quantity' ? formatQuantity(p.quantity, p.unit) : <MoneyText value={p.revenue} />}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {measure === 'quantity' ? <MoneyText value={p.revenue} /> : formatQuantity(p.quantity, p.unit)}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

function LowStockCard({ report }: { report: DashboardReport }) {
  const { lowCount, outCount, items } = report.lowStock;
  return (
    <Card
      title="Low stock"
      actions={
        <Link to="/inventory?low=1" className="inline-flex items-center gap-1 rounded text-sm font-medium text-primary hover:underline">
          View all <ArrowRight className="size-4" aria-hidden />
        </Link>
      }
    >
      {lowCount + outCount === 0 ? (
        <p className="text-sm text-muted-foreground">All products are above their low-stock level.</p>
      ) : (
        <>
          <div className="flex gap-2">
            {outCount > 0 && <Badge tone="red">{formatNumber(outCount)} out of stock</Badge>}
            {lowCount > 0 && <Badge tone="amber">{formatNumber(lowCount)} running low</Badge>}
          </div>
          <ul className="mt-3 divide-y divide-border">
            {items.map((item) => (
              <li key={item.productId}>
                <Link to={`/products/${item.productId}`} className="flex items-center justify-between gap-3 rounded-lg px-2 py-2.5 hover:bg-accent/60">
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-foreground">{item.name}</span>
                    <span className="block text-xs text-muted-foreground">
                      {item.sku} · low-stock level {formatQuantity(item.lowStockThreshold, item.unit)}
                    </span>
                  </span>
                  <span className={`shrink-0 text-sm font-medium tabular-nums ${Number(item.stockQuantity) <= 0 ? 'text-danger' : 'text-warning'}`}>
                    {Number(item.stockQuantity) <= 0 ? 'Out of stock' : `${formatQuantity(item.stockQuantity, item.unit)} left`}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}

/** Receivables and payables side by side: owed to us, owed by us. */
function CreditCard({ report }: { report: DashboardReport }) {
  const { receivables, payables } = report;
  return (
    <Card title="Credit" description="Owed to and by the business now; collected and paid out in this period.">
      <div className="grid gap-4 sm:grid-cols-2">
        <CreditColumn
          title="Receivables"
          to="/debtors"
          linkLabel="Open Debtors"
          total={receivables.totalOutstanding}
          overdue={receivables.overdueAmount}
          lines={[
            [`${formatNumber(receivables.debtorCount)} debtors`, `${formatNumber(receivables.openSaleCount)} open sales`],
            ['Collected', <MoneyText key="c" value={receivables.collected} />],
          ]}
        />
        <CreditColumn
          title="Payables"
          to="/payables"
          linkLabel="Open Payables"
          total={payables.totalPayable}
          overdue={payables.overdueAmount}
          lines={[
            [`${formatNumber(payables.supplierCount)} suppliers`, `${formatNumber(payables.openInvoiceCount)} open invoices`],
            ['Paid out', <MoneyText key="p" value={payables.paid} />],
          ]}
        />
      </div>
    </Card>
  );
}

function CreditColumn({
  title,
  to,
  linkLabel,
  total,
  overdue,
  lines,
}: {
  title: string;
  to: string;
  linkLabel: string;
  total: number;
  overdue: number;
  lines: [ReactNode, ReactNode][];
}) {
  return (
    <div className="rounded-lg border border-border p-4">
      <p className="text-sm font-medium text-muted-foreground">{title}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight">
        <MoneyText value={total} />
      </p>
      {Number(overdue) > 0 ? (
        <p className="mt-1 inline-flex items-center gap-1 text-sm font-medium text-danger">
          <AlertTriangle className="size-4" aria-hidden />
          <MoneyText value={overdue} /> overdue
        </p>
      ) : (
        <p className="mt-1 text-sm text-muted-foreground">Nothing overdue</p>
      )}
      <dl className="mt-3 space-y-1.5 text-sm">
        {lines.map(([label, value], i) => (
          <div key={i} className="flex justify-between gap-3">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="text-right tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <Link to={to} className="mt-3 inline-flex items-center gap-1 rounded text-sm font-medium text-primary hover:underline">
        {linkLabel} <ArrowRight className="size-4" aria-hidden />
      </Link>
    </div>
  );
}
