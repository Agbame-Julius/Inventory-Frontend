import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Card } from '../../components/ui/Card';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '../../components/ui/States';
import { formatDay, periodRange, type Period } from '../../lib/dates';
import { formatMoney, formatNumber, formatQuantity } from '../../lib/format';
import { useAuth } from '../auth/AuthContext';
import { fetchMyPeriods, fetchMySummary, PAYMENT_LABELS, saleKeys, type PeriodTotal, type SalesSummary } from './api';
import { PeriodPicker } from './PeriodPicker';

const CHOICES: Period[] = ['today', 'yesterday', 'week', 'month', 'last30'];
const BAR_COLOR = '#0f766e'; // brand-700

/** The signed-in seller's own totals for a period (revenue only, never cost or profit). */
export function MySummaryPage() {
  const { user } = useAuth();
  const [period, setPeriod] = useState<Period>('today');
  const { from, to } = periodRange(period, user?.tenantTimezone);
  const summary = useQuery({
    queryKey: saleKeys.summary(from, to),
    queryFn: () => fetchMySummary(from, to),
    placeholderData: keepPreviousData,
  });
  const periods = useQuery({ queryKey: saleKeys.periods, queryFn: fetchMyPeriods });

  return (
    <div className="space-y-6">
      <PageHeader title="My summary" description="Your completed sales. Voided sales are not counted." />

      <section aria-label="Today, this week and this month">
        {periods.isError && <ErrorState error={periods.error} onRetry={() => void periods.refetch()} />}
        <div className="grid gap-3 sm:grid-cols-3">
          <PeriodCard title="Today" period={periods.data?.today} currency={user?.currencyCode} />
          <PeriodCard title="This week" period={periods.data?.thisWeek} currency={user?.currencyCode} />
          <PeriodCard title="This month" period={periods.data?.thisMonth} currency={user?.currencyCode} />
        </div>
      </section>

      <h2 className="pt-2 text-lg font-semibold text-slate-900">Details</h2>
      <PeriodPicker value={period} options={CHOICES} onChange={setPeriod} />
      {summary.isPending && <LoadingState />}
      {summary.isError && <ErrorState error={summary.error} onRetry={() => void summary.refetch()} />}
      {summary.isSuccess && <SummaryBody summary={summary.data} currency={user?.currencyCode} />}
    </div>
  );
}

function SummaryBody({ summary, currency }: { summary: SalesSummary; currency?: string }) {
  const money = (value: number) => formatMoney(value, currency);
  return (
    <>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Sales" value={formatNumber(summary.saleCount)} />
        <Stat label="Revenue" value={money(summary.totalAmount)} />
        <Stat label="Average sale" value={money(summary.averageSale)} />
        <Stat label="Voided" value={formatNumber(summary.voidedCount)} />
      </dl>

      {summary.saleCount === 0 ? (
        <EmptyState title="No sales in this period" />
      ) : (
        <>
          {summary.byDay.length > 1 && (
            <Card title="Revenue by day">
              <DailyChart summary={summary} currency={currency} />
            </Card>
          )}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card title="By payment method">
              <ul className="divide-y divide-slate-100 text-sm">
                {summary.byPaymentMethod.map((p) => (
                  <li key={p.paymentMethod} className="flex justify-between gap-3 py-2.5">
                    <span className="text-slate-700">
                      {PAYMENT_LABELS[p.paymentMethod]}
                      <span className="text-slate-500"> · {formatNumber(p.saleCount)} {p.saleCount === 1 ? 'sale' : 'sales'}</span>
                    </span>
                    <span className="font-medium tabular-nums">{money(p.totalAmount)}</span>
                  </li>
                ))}
              </ul>
            </Card>
            <Card title="Top products">
              <ol className="divide-y divide-slate-100 text-sm">
                {summary.topProducts.map((p) => (
                  <li key={p.productId} className="flex justify-between gap-3 py-2.5">
                    <span className="min-w-0 truncate text-slate-700">
                      {p.productName}
                      <span className="text-slate-500"> · {formatQuantity(p.quantity, p.unit)}</span>
                    </span>
                    <span className="font-medium tabular-nums">{money(p.totalAmount)}</span>
                  </li>
                ))}
              </ol>
            </Card>
          </div>
        </>
      )}
    </>
  );
}

function PeriodCard({ title, period, currency }: { title: string; period?: PeriodTotal; currency?: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <h3 className="text-sm font-medium text-slate-500">{title}</h3>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">
        {period ? formatMoney(period.totalAmount, currency) : '—'}
      </p>
      <p className="mt-0.5 text-sm text-slate-500">
        {period ? `${formatNumber(period.saleCount)} ${period.saleCount === 1 ? 'sale' : 'sales'}` : '\u00a0'}
      </p>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <dt className="text-sm text-slate-500">{label}</dt>
      <dd className="mt-1 text-xl font-semibold tabular-nums text-slate-900">{value}</dd>
    </div>
  );
}

/** One series, so one colour and no legend; the same numbers are available as a table. */
function DailyChart({ summary, currency }: { summary: SalesSummary; currency?: string }) {
  const [asTable, setAsTable] = useState(false);
  const data = summary.byDay.map((d) => ({ ...d, label: formatDay(d.date), totalAmount: Number(d.totalAmount) }));
  return (
    <div>
      <div className="mb-3 flex justify-end">
        <button type="button" className="text-sm font-medium text-brand-700 hover:underline" onClick={() => setAsTable((v) => !v)}>
          {asTable ? 'Show chart' : 'Show as table'}
        </button>
      </div>
      {asTable ? (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
              <th className="py-2 font-medium">Day</th>
              <th className="py-2 text-right font-medium">Sales</th>
              <th className="py-2 text-right font-medium">Revenue</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data.map((d) => (
              <tr key={d.date}>
                <td className="py-2">{d.label}</td>
                <td className="py-2 text-right tabular-nums">{formatNumber(d.saleCount)}</td>
                <td className="py-2 text-right tabular-nums">{formatMoney(d.totalAmount, currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="h-64" role="img" aria-label={`Revenue per day from ${summary.from} to ${summary.to}`}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: 0 }} barCategoryGap="25%">
              <CartesianGrid vertical={false} stroke="#e2e8f0" />
              <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: '#cbd5e1' }} tick={{ fontSize: 12, fill: '#64748b' }} minTickGap={12} />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={56}
                tick={{ fontSize: 12, fill: '#64748b' }}
                tickFormatter={(v: number) => formatNumber(v)}
              />
              <Tooltip
                cursor={{ fill: '#f1f5f9' }}
                formatter={(value) => [formatMoney(Number(value), currency), 'Revenue']}
                labelStyle={{ color: '#0f172a', fontWeight: 600 }}
                contentStyle={{ borderRadius: 8, borderColor: '#e2e8f0', fontSize: 13 }}
              />
              <Bar dataKey="totalAmount" fill={BAR_COLOR} radius={[4, 4, 0, 0]} maxBarSize={32} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
