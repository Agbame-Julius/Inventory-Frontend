import { useState, type ReactNode } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { buttonClassName } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ErrorState, LoadingState, PageHeader } from '../../components/ui/States';
import { TextField } from '../../components/ui/TextField';
import { periodRange, PERIOD_LABELS, todayIn, type DateRange } from '../../lib/dates';
import { formatMoney, formatNumber, formatQuantity } from '../../lib/format';
import { useAuth } from '../auth/AuthContext';
import { PAYMENT_LABELS } from '../sales/api';
import { fetchDashboard, reportKeys, type DashboardReport, type ProductPerformance } from './api';
import { TrendChart } from './TrendChart';

type Choice = 'today' | 'week' | 'month' | 'custom';
const CHOICES: Choice[] = ['today', 'week', 'month', 'custom'];

/** Tenant admin home: how the business is doing over a period. */
export function DashboardPage() {
  const { user } = useAuth();
  const zone = user?.tenantTimezone;
  const today = todayIn(zone);
  const [choice, setChoice] = useState<Choice>('today');
  const [custom, setCustom] = useState<DateRange>({ from: today, to: today });

  const range = choice === 'custom' ? custom : periodRange(choice, zone);
  const invalid = choice === 'custom' && (!custom.from || !custom.to || custom.to < custom.from);
  const report = useQuery({
    queryKey: reportKeys.dashboard(range.from, range.to),
    queryFn: () => fetchDashboard(range.from, range.to),
    placeholderData: keepPreviousData,
    enabled: !invalid,
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        description={user?.tenantName}
        actions={
          <Link to="/sell" className={buttonClassName()}>
            New sale
          </Link>
        }
      />

      <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
        <div role="group" aria-label="Period" className="flex flex-wrap gap-2">
          {CHOICES.map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={choice === c}
              onClick={() => setChoice(c)}
              className={`min-h-9 rounded-full border px-3 text-sm font-medium ${
                choice === c ? 'border-brand-700 bg-brand-700 text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {c === 'custom' ? 'Custom' : PERIOD_LABELS[c]}
            </button>
          ))}
        </div>
        {choice === 'custom' && (
          <div className="flex gap-3">
            <TextField label="From" type="date" value={custom.from} max={today} onChange={(e) => setCustom((r) => ({ ...r, from: e.target.value }))} />
            <TextField
              label="To"
              type="date"
              value={custom.to}
              max={today}
              onChange={(e) => setCustom((r) => ({ ...r, to: e.target.value }))}
              error={invalid ? 'Must be on or after the start date' : undefined}
            />
          </div>
        )}
      </div>

      {!invalid && report.isPending && <LoadingState />}
      {report.isError && <ErrorState error={report.error} onRetry={() => void report.refetch()} />}
      {!invalid && report.data && <DashboardBody report={report.data} currency={user?.currencyCode} />}
    </div>
  );
}

function DashboardBody({ report, currency }: { report: DashboardReport; currency?: string }) {
  const { totals, previous } = report;
  const money = (v: number) => formatMoney(v, currency);
  const margin = Number(totals.revenue) > 0 ? (Number(totals.profit) / Number(totals.revenue)) * 100 : null;
  const salesLink = (extra = '') => `/sales?from=${report.from}&to=${report.to}${extra}`;

  return (
    <>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Revenue" value={money(totals.revenue)} change={change(totals.revenue, previous.revenue)} />
        <Kpi
          label="Profit"
          value={money(totals.profit)}
          change={change(totals.profit, previous.profit)}
          note={margin === null ? undefined : `${margin.toFixed(1)}% margin`}
        />
        <Kpi label="Transactions" value={formatNumber(totals.saleCount)} change={change(totals.saleCount, previous.saleCount)} />
        <Kpi
          label="Average sale"
          value={money(totals.averageSale)}
          note={totals.voidedCount > 0 ? `${formatNumber(totals.voidedCount)} voided, not counted` : undefined}
        />
      </dl>
      <p className="-mt-3 text-xs text-slate-500">Changes compare with the {dayCount(report)} before this period.</p>

      <Card title="Sales trend">
        {report.trend.length > 1 ? (
          <TrendChart trend={report.trend} granularity={report.granularity} currency={currency} />
        ) : (
          <p className="text-sm text-slate-500">Choose a longer period, such as this week or this month, to see the trend.</p>
        )}
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <ProductsCard report={report} currency={currency} salesLink={salesLink} />

        <Card title="Sales per person">
          {report.salesPersons.length === 0 ? (
            <p className="text-sm text-slate-500">No sales persons yet.</p>
          ) : (
            <SharedBars
              rows={report.salesPersons.map((p) => ({
                key: p.userId,
                to: salesLink(`&salesPersonId=${p.userId}`),
                label: (
                  <>
                    {p.fullName}
                    {p.role === 'TENANT_ADMIN' && <span className="text-slate-500"> (admin)</span>}
                    {!p.active && <span className="text-slate-500"> (inactive)</span>}
                  </>
                ),
                detail: `${formatNumber(p.saleCount)} ${p.saleCount === 1 ? 'sale' : 'sales'} · profit ${money(p.profit)}`,
                value: Number(p.revenue),
                valueText: money(p.revenue),
              }))}
            />
          )}
        </Card>

        <LowStockCard report={report} />

        <Card title="Payment methods">
          {report.paymentMethods.length === 0 ? (
            <p className="text-sm text-slate-500">No sales in this period.</p>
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

type Change = { percent: number } | { fromZero: true } | null;

/** Relative change vs the previous period; null when both are zero. */
export function change(current: number, previous: number): Change {
  const now = Number(current);
  const before = Number(previous);
  if (before === 0) {
    return now === 0 ? null : { fromZero: true };
  }
  return { percent: ((now - before) / Math.abs(before)) * 100 };
}

function dayCount(report: DashboardReport): string {
  const days = Math.round((Date.parse(report.to) - Date.parse(report.from)) / 86_400_000) + 1;
  return days === 1 ? 'day' : `${days} days`;
}

function Kpi({ label, value, change: delta, note }: { label: string; value: string; change?: Change; note?: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <dt className="text-sm text-slate-500">{label}</dt>
      <dd className="mt-1 text-xl font-semibold tabular-nums text-slate-900">{value}</dd>
      {delta && (
        <dd className="mt-1 text-xs text-slate-600">
          {'fromZero' in delta ? (
            'None in the previous period'
          ) : (
            <>
              <span aria-hidden>{delta.percent >= 0 ? '▲' : '▼'}</span>{' '}
              {delta.percent >= 0 ? 'Up' : 'Down'} {Math.abs(delta.percent).toFixed(0)}% vs previous
            </>
          )}
        </dd>
      )}
      {note && <dd className="mt-1 text-xs text-slate-500">{note}</dd>}
    </div>
  );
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
          <Link to={r.to} className="block rounded-lg px-2 py-2 hover:bg-slate-50">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 truncate font-medium text-slate-900">{r.label}</span>
              <span className="shrink-0 font-medium tabular-nums text-slate-900">{r.valueText}</span>
            </div>
            <div className="mt-1.5 h-1.5 rounded-full bg-slate-100" aria-hidden>
              <div className="h-1.5 rounded-full bg-brand-600" style={{ width: max > 0 ? `${(r.value / max) * 100}%` : '0%' }} />
            </div>
            <p className="mt-1 text-xs text-slate-500">{r.detail}</p>
          </Link>
        </li>
      ))}
    </ul>
  );
}

type Ranking = 'top' | 'lowest';
type Measure = 'quantity' | 'revenue';

function ProductsCard({
  report,
  currency,
  salesLink,
}: {
  report: DashboardReport;
  currency?: string;
  salesLink: (extra?: string) => string;
}) {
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
      <div className="flex flex-wrap gap-2">
        <Toggle<Ranking> label="Ranking" value={ranking} onChange={setRanking} options={[['top', 'Top sellers'], ['lowest', 'Lowest sellers']]} />
        <Toggle<Measure> label="Measure" value={measure} onChange={setMeasure} options={[['quantity', 'By quantity'], ['revenue', 'By revenue']]} />
      </div>
      {ranking === 'lowest' && <p className="mt-3 text-xs text-slate-500">Products on sale, including those that sold nothing.</p>}
      {rows.length === 0 ? (
        <p className="mt-4 text-sm text-slate-500">No products sold in this period.</p>
      ) : (
        <ol className="mt-3 divide-y divide-slate-100">
          {rows.map((p, i) => (
            <li key={p.productId}>
              <Link to={salesLink(`&productId=${p.productId}`)} className="flex items-center justify-between gap-3 rounded-lg px-2 py-2.5 hover:bg-slate-50">
                <span className="flex min-w-0 items-center gap-3">
                  <span className="w-5 shrink-0 text-right text-sm tabular-nums text-slate-400">{i + 1}</span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-slate-900">{p.name}</span>
                    <span className="block text-xs text-slate-500">
                      {p.sku} · {formatNumber(p.saleCount)} {p.saleCount === 1 ? 'sale' : 'sales'}
                    </span>
                  </span>
                </span>
                <span className="shrink-0 text-right text-sm tabular-nums">
                  <span className="block font-medium text-slate-900">
                    {measure === 'quantity' ? formatQuantity(p.quantity, p.unit) : formatMoney(p.revenue, currency)}
                  </span>
                  <span className="block text-xs text-slate-500">
                    {measure === 'quantity' ? formatMoney(p.revenue, currency) : formatQuantity(p.quantity, p.unit)}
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

function Toggle<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: [T, string][];
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-lg border border-slate-300 p-0.5">
      {options.map(([option, text]) => (
        <button
          key={option}
          type="button"
          aria-pressed={value === option}
          onClick={() => onChange(option)}
          className={`rounded-md px-3 py-1.5 text-sm font-medium ${value === option ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

function LowStockCard({ report }: { report: DashboardReport }) {
  const { lowCount, outCount, items } = report.lowStock;
  return (
    <Card title="Low stock">
      {lowCount + outCount === 0 ? (
        <p className="text-sm text-slate-500">All products are above their low-stock level.</p>
      ) : (
        <>
          <div className="flex gap-2">
            {outCount > 0 && <Badge tone="red">{formatNumber(outCount)} out of stock</Badge>}
            {lowCount > 0 && <Badge tone="amber">{formatNumber(lowCount)} running low</Badge>}
          </div>
          <ul className="mt-3 divide-y divide-slate-100">
            {items.map((item) => (
              <li key={item.productId}>
                <Link to={`/products/${item.productId}`} className="flex items-center justify-between gap-3 rounded-lg px-2 py-2.5 hover:bg-slate-50">
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-slate-900">{item.name}</span>
                    <span className="block text-xs text-slate-500">
                      {item.sku} · low-stock level {formatQuantity(item.lowStockThreshold, item.unit)}
                    </span>
                  </span>
                  <span className={`shrink-0 text-sm font-medium tabular-nums ${Number(item.stockQuantity) <= 0 ? 'text-red-700' : 'text-amber-700'}`}>
                    {Number(item.stockQuantity) <= 0 ? 'Out of stock' : `${formatQuantity(item.stockQuantity, item.unit)} left`}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
      <Link to="/stock?low=1" className="mt-3 inline-block text-sm font-medium text-brand-700 hover:underline">
        View all low stock →
      </Link>
    </Card>
  );
}

