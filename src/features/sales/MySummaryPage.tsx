import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Banknote, HandCoins, ReceiptText } from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { MoneyText } from '../../components/ui/MoneyText';
import { SkeletonCards } from '../../components/ui/Skeleton';
import { StatCard } from '../../components/ui/StatCard';
import { EmptyState, ErrorState, PageHeader } from '../../components/ui/States';
import { useChartColors } from '../../lib/chartTheme';
import { formatDay, periodRange, type Period } from '../../lib/dates';
import { formatMoney, formatNumber, formatQuantity } from '../../lib/format';
import { useAuth } from '../auth/AuthContext';
import { fetchMyPeriods, fetchMySummary, PAYMENT_LABELS, saleKeys, type PeriodTotal, type SalesSummary } from './api';
import { PeriodPicker } from './PeriodPicker';

const CHOICES: Period[] = ['today', 'yesterday', 'week', 'month', 'last30'];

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
      <PageHeader
        title="My summary"
        description="Your completed sales. Credit sales count on the day you made them; voided sales are not counted."
      />

      <section aria-label="Today, this week and this month">
        {periods.isError && <ErrorState error={periods.error} onRetry={() => void periods.refetch()} />}
        <div className="grid gap-3 sm:grid-cols-3">
          <PeriodCard title="Today" period={periods.data?.today} currency={user?.currencyCode} />
          <PeriodCard title="This week" period={periods.data?.thisWeek} currency={user?.currencyCode} />
          <PeriodCard title="This month" period={periods.data?.thisMonth} currency={user?.currencyCode} />
        </div>
      </section>

      <h2 className="pt-2 text-lg font-semibold text-foreground">Details</h2>
      <PeriodPicker value={period} options={CHOICES} onChange={setPeriod} />
      {summary.isPending && <SkeletonCards />}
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
        <StatCard
          label="Sales"
          icon={ReceiptText}
          value={money(summary.totalAmount)}
          note={`${formatNumber(summary.saleCount)} ${summary.saleCount === 1 ? 'sale' : 'sales'} · average ${money(summary.averageSale)}${
            summary.voidedCount > 0 ? ` · ${formatNumber(summary.voidedCount)} voided` : ''
          }`}
        />
        <StatCard
          label="Paid at the till"
          icon={Banknote}
          tone="success"
          value={money(summary.paidAmount)}
          note={`${formatNumber(summary.paidCount)} cash, mobile money, card or other`}
        />
        <StatCard
          label="On credit"
          icon={HandCoins}
          tone="warning"
          value={money(summary.creditAmount)}
          note={`${formatNumber(summary.creditCount)} credit ${summary.creditCount === 1 ? 'sale' : 'sales'}`}
        />
        <StatCard
          label="Your customers owe now"
          icon={HandCoins}
          tone={Number(summary.overdueCredit) > 0 ? 'danger' : 'default'}
          value={money(summary.outstandingCredit)}
          note={Number(summary.overdueCredit) > 0 ? `${money(summary.overdueCredit)} overdue` : 'Nothing overdue'}
          to="/debtors"
        />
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
              <ul className="divide-y divide-border text-sm">
                {summary.byPaymentMethod.map((p) => (
                  <li key={p.paymentMethod} className="flex justify-between gap-3 py-2.5">
                    <span className="text-foreground">
                      {PAYMENT_LABELS[p.paymentMethod]}
                      <span className="text-muted-foreground"> · {formatNumber(p.saleCount)} {p.saleCount === 1 ? 'sale' : 'sales'}</span>
                    </span>
                    <span className="font-medium tabular-nums">{money(p.totalAmount)}</span>
                  </li>
                ))}
              </ul>
            </Card>
            <Card title="Top products">
              <ol className="divide-y divide-border text-sm">
                {summary.topProducts.map((p) => (
                  <li key={p.productId} className="flex justify-between gap-3 py-2.5">
                    <span className="min-w-0 truncate text-foreground">
                      {p.productName}
                      <span className="text-muted-foreground"> · {formatQuantity(p.quantity, p.unit)}</span>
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

function PeriodCard({ title, period }: { title: string; period?: PeriodTotal; currency?: string }) {
  return (
    <StatCard
      label={title}
      value={period ? <MoneyText value={period.totalAmount} /> : '—'}
      note={period ? `${formatNumber(period.saleCount)} ${period.saleCount === 1 ? 'sale' : 'sales'}` : '\u00a0'}
    />
  );
}

/** One series, so one colour and no legend; the same numbers are available as a table. */
function DailyChart({ summary, currency }: { summary: SalesSummary; currency?: string }) {
  const [asTable, setAsTable] = useState(false);
  const colors = useChartColors();
  const data = summary.byDay.map((d) => ({ ...d, label: formatDay(d.date), totalAmount: Number(d.totalAmount) }));
  return (
    <div>
      <div className="mb-3 flex justify-end">
        <button type="button" className="text-sm font-medium text-primary hover:underline" onClick={() => setAsTable((v) => !v)}>
          {asTable ? 'Show chart' : 'Show as table'}
        </button>
      </div>
      {asTable ? (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
              <th className="py-2 font-medium">Day</th>
              <th className="py-2 text-right font-medium">Sales</th>
              <th className="py-2 text-right font-medium">Revenue</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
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
              <CartesianGrid vertical={false} stroke={colors.grid} />
              <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: colors.axis }} tick={{ fontSize: 12, fill: colors.tick }} minTickGap={12} />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={56}
                tick={{ fontSize: 12, fill: colors.tick }}
                tickFormatter={(v: number) => formatNumber(v)}
              />
              <Tooltip
                cursor={{ fill: colors.cursor }}
                formatter={(value) => [formatMoney(Number(value), currency), 'Revenue']}
                labelStyle={{ color: colors.text, fontWeight: 600 }}
                contentStyle={{ borderRadius: 8, borderColor: colors.border, background: colors.surface, color: colors.text, fontSize: 13 }}
              />
              <Bar dataKey="totalAmount" fill={colors.bar} radius={[4, 4, 0, 0]} maxBarSize={32} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
