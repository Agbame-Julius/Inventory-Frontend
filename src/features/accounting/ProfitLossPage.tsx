import { useState, type ReactNode } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Coins, FileDown, FileSpreadsheet, Printer, Receipt, TrendingUp, Wallet } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { DateRangePicker, type RangeValue } from '../../components/ui/DateRangePicker';
import { MoneyText } from '../../components/ui/MoneyText';
import { SkeletonCards, SkeletonRows } from '../../components/ui/Skeleton';
import { StatCard } from '../../components/ui/StatCard';
import { ErrorState, PageHeader } from '../../components/ui/States';
import { cn } from '../../lib/cn';
import { periodRange, todayIn } from '../../lib/dates';
import { formatDate } from '../../lib/format';
import { useAuth } from '../auth/AuthContext';
import { accountingKeys, downloadProfitLossCsv, fetchProfitLoss, type ProfitAndLoss } from './api';
import { downloadStatementPdf, pdfMoney, type PdfRow } from './pdf';
import { StatementHeader, changeOf, percent } from './shared';

interface Line {
  label: string;
  current: number;
  previous: number;
  kind: 'line' | 'subtotal' | 'total' | 'section';
  indent?: number;
  /** For costs, going up is bad. */
  cost?: boolean;
}

function linesOf(p: ProfitAndLoss): Line[] {
  const q = p.previous!;
  const previousExpense = new Map(q.expenses.map((e) => [e.category, e.amount]));
  const categories = [...p.expenses.map((e) => e.category), ...q.expenses.map((e) => e.category).filter((c) => !p.expenses.some((e) => e.category === c))];
  const currentExpense = new Map(p.expenses.map((e) => [e.category, e.amount]));
  return [
    { label: 'Revenue', current: p.revenue, previous: q.revenue, kind: 'subtotal' },
    { label: 'Cash, mobile money and card sales', current: p.cashSales, previous: q.cashSales, kind: 'line', indent: 1 },
    { label: 'Credit sales', current: p.creditSales, previous: q.creditSales, kind: 'line', indent: 1 },
    { label: 'Cost of goods sold', current: -p.costOfGoodsSold, previous: -q.costOfGoodsSold, kind: 'line', cost: true },
    { label: 'Gross profit', current: p.grossProfit, previous: q.grossProfit, kind: 'subtotal' },
    { label: 'Operating expenses', current: 0, previous: 0, kind: 'section' },
    ...categories.map<Line>((c) => ({ label: c, current: -(currentExpense.get(c) ?? 0), previous: -(previousExpense.get(c) ?? 0), kind: 'line', indent: 1, cost: true })),
    { label: 'Total operating expenses', current: -p.totalExpenses, previous: -q.totalExpenses, kind: 'subtotal', cost: true },
    { label: 'Inventory adjustment loss/gain', current: p.inventoryAdjustment, previous: q.inventoryAdjustment, kind: 'line' },
    { label: 'Net profit', current: p.netProfit, previous: q.netProfit, kind: 'total' },
  ];
}

/**
 * Profit and loss for a period, compared with the period of the same length
 * just before. Accrual basis: credit sales count on the day they are made.
 */
export function ProfitLossPage() {
  const { user } = useAuth();
  const zone = user?.tenantTimezone;
  const today = todayIn(zone);
  const [period, setPeriod] = useState<RangeValue>({ choice: 'month', range: periodRange('month', zone) });
  const range = period.range ?? { from: today, to: today };
  const query = useQuery({
    queryKey: accountingKeys.profitLoss(range.from, range.to),
    queryFn: () => fetchProfitLoss(range.from, range.to),
    placeholderData: keepPreviousData,
  });
  const p = query.data;
  const q = p?.previous ?? undefined;

  const exportPdf = async () => {
    if (!p || !q) return;
    const rows: PdfRow[] = linesOf(p).map((l) => ({
      kind: l.kind,
      indent: l.indent,
      cells: l.kind === 'section' ? [l.label, '', ''] : [l.label, pdfMoney(l.current), pdfMoney(l.previous)],
    }));
    await downloadStatementPdf({
      filename: `profit-and-loss-${p.from}-to-${p.to}.pdf`,
      business: user?.tenantName ?? '',
      title: 'Profit and loss',
      subtitle: `${formatDate(p.from)} to ${formatDate(p.to)}`,
      currency: p.currency,
      head: ['', `${formatDate(p.from)} – ${formatDate(p.to)}`, `${formatDate(q.from)} – ${formatDate(q.to)}`],
      rows,
      notes: [
        `Gross margin ${percent(p.grossMargin)} · Net margin ${percent(p.netMargin)}`,
        'Accrual basis: sales count on the day they are made, paid or not. Voids come off on the day they are voided.',
      ],
    });
  };

  return (
    <div className="space-y-6">
      <StatementHeader business={user?.tenantName} title="Profit and loss" subtitle={p ? `${formatDate(p.from)} to ${formatDate(p.to)}` : ''} currency={p?.currency} />
      <PageHeader
        title="Profit and loss"
        description="What the business earned and spent. Credit sales count on the day they are made, paid or not."
        actions={
          <div className="flex flex-wrap gap-2 print:hidden">
            <DateRangePicker value={period} onChange={setPeriod} today={today} timeZone={zone} options={['month', 'last30', 'week', 'today']} />
            <Button variant="secondary" onClick={() => void downloadProfitLossCsv(range.from, range.to).catch(() => toast.error('Could not download the CSV'))}>
              <FileSpreadsheet aria-hidden /> CSV
            </Button>
            <Button variant="secondary" disabled={!p} onClick={() => void exportPdf().catch(() => toast.error('Could not make the PDF'))}>
              <FileDown aria-hidden /> PDF
            </Button>
            <Button variant="ghost" onClick={() => window.print()} aria-label="Print">
              <Printer aria-hidden />
            </Button>
          </div>
        }
      />

      {query.isPending ? (
        <SkeletonCards count={4} />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        p &&
        q && (
          <>
            <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4 print:hidden">
              <StatCard label="Revenue" icon={TrendingUp} value={<MoneyText value={p.revenue} />} trend={{ change: changeOf(p.revenue, q.revenue), label: 'vs previous period' }} />
              <StatCard label="Gross profit" icon={Coins} tone="success" value={<MoneyText value={p.grossProfit} />} note={`${percent(p.grossMargin)} margin`} trend={{ change: changeOf(p.grossProfit, q.grossProfit) }} />
              <StatCard label="Expenses" icon={Wallet} tone="warning" value={<MoneyText value={p.totalExpenses} />} trend={{ change: changeOf(p.totalExpenses, q.totalExpenses), inverse: true }} />
              <StatCard
                label="Net profit"
                icon={Receipt}
                tone={p.netProfit < 0 ? 'danger' : 'success'}
                value={<MoneyText value={p.netProfit} tone={p.netProfit < 0 ? 'danger' : undefined} />}
                note={`${percent(p.netMargin)} margin`}
                trend={{ change: changeOf(p.netProfit, q.netProfit) }}
              />
            </dl>

            {p.revenue > 0 && <WhereSalesWent p={p} />}

            <Card padded={false} title="Statement" description={`${formatDate(p.from)} – ${formatDate(p.to)}, compared with ${formatDate(q.from)} – ${formatDate(q.to)}`}>
              {query.isFetching && !query.isPending ? <SkeletonRows rows={2} /> : null}
              <StatementTable lines={linesOf(p)} currentLabel="This period" previousLabel="Previous" />
            </Card>
          </>
        )
      )}
    </div>
  );
}

/** "Of every 100 sold": goods, expenses and what is left. */
function WhereSalesWent({ p }: { p: ProfitAndLoss }) {
  const parts = [
    { label: 'Paid for the goods', value: p.costOfGoodsSold, className: 'bg-chart-2' },
    { label: 'Expenses', value: Math.max(0, p.totalExpenses - p.inventoryAdjustment), className: 'bg-warning' },
    { label: p.netProfit >= 0 ? 'Net profit' : 'Loss', value: Math.abs(p.netProfit), className: p.netProfit >= 0 ? 'bg-success' : 'bg-danger' },
  ];
  const total = parts.reduce((s, x) => s + x.value, 0) || 1;
  return (
    <Card title="Of every 100 you sold" className="print:hidden">
      <div className="flex h-4 overflow-hidden rounded-full bg-muted" role="img" aria-label={parts.map((x) => `${x.label} ${Math.round((x.value / total) * 100)}`).join(', ')}>
        {parts.map((x) => (
          <div key={x.label} className={x.className} style={{ width: `${(x.value / total) * 100}%` }} />
        ))}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm">
        {parts.map((x) => (
          <li key={x.label} className="flex items-center gap-2">
            <span className={cn('size-2.5 rounded-full', x.className)} aria-hidden />
            {x.label}: <span className="font-medium tabular-nums">{Math.round((x.value / p.revenue) * 100)}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function StatementTable({ lines, currentLabel, previousLabel }: { lines: Line[]; currentLabel: string; previousLabel: string }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border text-left text-xs uppercase tracking-wider text-muted-foreground">
            <th scope="col" className="px-5 py-2.5 font-medium">
              <span className="sr-only">Line</span>
            </th>
            <th scope="col" className="px-5 py-2.5 text-right font-medium">
              {currentLabel}
            </th>
            <th scope="col" className="px-5 py-2.5 text-right font-medium">
              {previousLabel}
            </th>
            <th scope="col" className="hidden px-5 py-2.5 text-right font-medium sm:table-cell">
              Change
            </th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l) => (
            <StatementRow key={`${l.kind}-${l.label}`} line={l} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function StatementRow({ line }: { line: Line }) {
  if (line.kind === 'section') {
    return (
      <tr className="bg-muted/50">
        <th scope="row" colSpan={4} className="px-5 py-2 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {line.label}
        </th>
      </tr>
    );
  }
  const change = changeOf(line.current, line.previous);
  // For cost lines (shown negative), a more negative figure is worse.
  const good = change === null || change === 0 ? null : line.current > line.previous;
  return (
    <tr className={cn('border-b border-border/60', line.kind === 'subtotal' && 'font-semibold', line.kind === 'total' && 'bg-primary-soft font-semibold text-primary-soft-foreground')}>
      <th scope="row" className={cn('px-5 py-2.5 text-left font-[inherit]', line.indent ? 'pl-10 font-normal text-muted-foreground' : '')}>
        {line.label}
      </th>
      <td className="px-5 py-2.5 text-right">
        <Money value={line.current} />
      </td>
      <td className="px-5 py-2.5 text-right text-muted-foreground">
        <Money value={line.previous} />
      </td>
      <td className="hidden px-5 py-2.5 text-right sm:table-cell">
        {change === null ? (
          <span className="text-muted-foreground">—</span>
        ) : (
          <span className={cn('tabular-nums', good === true && 'text-success', good === false && 'text-danger')}>
            {change > 0 ? '+' : ''}
            {(change * 100).toFixed(1)}%
          </span>
        )}
      </td>
    </tr>
  );
}

function Money({ value }: { value: number }): ReactNode {
  // -0 (a cost line with nothing in it) shows as 0.
  const v = value || 0;
  return <MoneyText value={v} tone={v < 0 ? 'danger' : undefined} />;
}
