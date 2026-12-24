import { useMemo, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { AlertTriangle, CheckCircle2, ChevronRight, FileDown, FileSpreadsheet, Printer, Settings2 } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Modal } from '../../components/ui/Modal';
import { MoneyText } from '../../components/ui/MoneyText';
import { SkeletonCards, SkeletonRows } from '../../components/ui/Skeleton';
import { ErrorState, PageHeader } from '../../components/ui/States';
import { SelectField, TextField } from '../../components/ui/TextField';
import { cn } from '../../lib/cn';
import { useTheme } from '../../lib/theme';
import { todayIn } from '../../lib/dates';
import { formatDate, formatMoney } from '../../lib/format';
import { useAuth } from '../auth/AuthContext';
import {
  accountingKeys,
  downloadBalanceSheetCsv,
  fetchBalanceSheet,
  fetchDrillDown,
  type BalanceSheet,
  type BalanceSheetLine,
  type BalanceSheetSection,
  type DrillDownItem,
} from './api';
import { downloadStatementPdf, pdfMoney, type PdfRow } from './pdf';
import { StatementHeader } from './shared';

type Compare = 'none' | 'month' | 'year' | 'custom';

/** Categorical slots 1-4 of the validated default palette (light / dark). */
const SLOTS = {
  light: ['#257de0', '#f47230', '#00b894', '#f2a600'],
  dark: ['#338ced', '#e76624', '#00a888', '#d28e05'],
};

function monthEndBefore(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 0)).toISOString().slice(0, 10);
}

function yearEndBefore(iso: string): string {
  return `${Number(iso.slice(0, 4)) - 1}-12-31`;
}

const DRILLABLE = (key: string) => key === 'receivables' || key === 'payables' || key.startsWith('cash:');

/**
 * The balance sheet as at a date: what the business owns, what it owes and
 * the owner's share. Assets always equal liabilities plus equity; a badge
 * shows the check. Lines open what makes them up.
 */
export function BalanceSheetPage() {
  const { user } = useAuth();
  const today = todayIn(user?.tenantTimezone);
  const [asAt, setAsAt] = useState(today);
  const [compare, setCompare] = useState<Compare>('none');
  const [customCompare, setCustomCompare] = useState(monthEndBefore(today));
  const [drill, setDrill] = useState<BalanceSheetLine | null>(null);

  const compareTo =
    compare === 'month' ? monthEndBefore(asAt) : compare === 'year' ? yearEndBefore(asAt) : compare === 'custom' ? customCompare : null;
  const query = useQuery({
    queryKey: accountingKeys.balanceSheet(asAt, compareTo),
    queryFn: () => fetchBalanceSheet(asAt, compareTo),
    placeholderData: keepPreviousData,
  });
  const sheet = query.data;

  const exportPdf = async () => {
    if (!sheet) return;
    const comparing = Boolean(sheet.compareTo);
    const rows: PdfRow[] = [];
    let side: string | null = null;
    for (const section of sheet.sections) {
      if (section.side !== side) {
        side = section.side;
        rows.push({ kind: 'section', cells: [side === 'ASSETS' ? 'Assets' : side === 'LIABILITIES' ? 'Liabilities' : 'Equity', '', ...(comparing ? [''] : [])] });
      }
      rows.push({ kind: 'line', cells: [section.title, '', ...(comparing ? [''] : [])] });
      for (const line of section.lines) {
        rows.push({ kind: 'line', indent: 1, cells: [line.label, pdfMoney(line.amount), ...(comparing ? [pdfMoney(line.compareAmount)] : [])] });
      }
      rows.push({ kind: 'subtotal', cells: [`Total ${section.title.toLowerCase()}`, pdfMoney(section.total), ...(comparing ? [pdfMoney(section.compareTotal)] : [])] });
      if (section.key === 'nonCurrentAssets') {
        rows.push({ kind: 'total', cells: ['Total assets', pdfMoney(sheet.totals.totalAssets), ...(comparing ? [pdfMoney(sheet.compareTotals?.totalAssets)] : [])] });
      }
    }
    rows.push({ kind: 'total', cells: ['Total liabilities and equity', pdfMoney(sheet.totals.liabilitiesAndEquity), ...(comparing ? [pdfMoney(sheet.compareTotals?.liabilitiesAndEquity)] : [])] });
    await downloadStatementPdf({
      filename: `balance-sheet-${sheet.asAt}.pdf`,
      business: sheet.businessName,
      title: 'Balance sheet',
      subtitle: `As at ${formatDate(sheet.asAt)}`,
      currency: sheet.currency,
      head: ['', `As at ${formatDate(sheet.asAt)}`, ...(comparing ? [`As at ${formatDate(sheet.compareTo)}`] : [])],
      rows,
      notes: [
        sheet.balanced ? 'Assets equal liabilities plus equity.' : `Out of balance by ${pdfMoney(sheet.difference)}.`,
        'Inventory is valued at the latest purchase cost. No depreciation, tax or returns in this version.',
      ],
    });
  };

  return (
    <div className="space-y-6">
      <StatementHeader business={sheet?.businessName} title="Balance sheet" subtitle={`As at ${formatDate(asAt)}`} currency={sheet?.currency} />
      <PageHeader
        title="Balance sheet"
        description="What the business owns, what it owes, and what is left for the owner."
        actions={
          <div className="flex flex-wrap gap-2 print:hidden">
            <Button variant="secondary" onClick={() => void downloadBalanceSheetCsv(asAt, compareTo).catch(() => toast.error('Could not download the CSV'))}>
              <FileSpreadsheet aria-hidden /> CSV
            </Button>
            <Button variant="secondary" disabled={!sheet} onClick={() => void exportPdf().catch(() => toast.error('Could not make the PDF'))}>
              <FileDown aria-hidden /> PDF
            </Button>
            <Button variant="ghost" onClick={() => window.print()} aria-label="Print">
              <Printer aria-hidden />
            </Button>
          </div>
        }
      />

      <Card className="print:hidden">
        <div className="flex flex-wrap items-end gap-4">
          <TextField label="As at" type="date" value={asAt} max={today} onChange={(e) => e.target.value && setAsAt(e.target.value)} className="w-44" />
          <SelectField label="Compare with" value={compare} onChange={(e) => setCompare(e.target.value as Compare)} className="w-56">
            <option value="none">No comparison</option>
            <option value="month">Previous month end ({formatDate(monthEndBefore(asAt))})</option>
            <option value="year">Previous year end ({formatDate(yearEndBefore(asAt))})</option>
            <option value="custom">Another date</option>
          </SelectField>
          {compare === 'custom' && (
            <TextField label="Compare date" type="date" value={customCompare} max={today} onChange={(e) => e.target.value && setCustomCompare(e.target.value)} className="w-44" />
          )}
          {sheet && <BalanceBadge sheet={sheet} />}
        </div>
      </Card>

      {query.isPending ? (
        <SkeletonCards count={3} />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        sheet && (
          <>
            {!sheet.openingBalancesSet && (
              <Alert tone="info" title="No opening balances yet" className="print:hidden">
                The books start at zero on {formatDate(sheet.booksStart)}. If the business had money, stock or debts before then,{' '}
                <Link to="/accounting/opening-balances" className="font-medium text-primary hover:underline">
                  set the opening balances
                </Link>
                .
              </Alert>
            )}
            {sheet.warnings.map((w) => (
              <Alert key={w} tone={w.startsWith('The balance sheet') ? 'error' : 'warning'} className="print:hidden">
                {w}
              </Alert>
            ))}
            <Summary sheet={sheet} />
            <Card padded={false} title={`As at ${formatDate(sheet.asAt)}`} description={`${sheet.businessName} · amounts in ${sheet.currency}`}
              actions={
                <Button variant="ghost" size="sm" asChild className="print:hidden">
                  <Link to="/accounting/opening-balances">
                    <Settings2 aria-hidden /> Opening balances
                  </Link>
                </Button>
              }
            >
              {query.isFetching && <SkeletonRows rows={1} />}
              <Statement sheet={sheet} onDrill={setDrill} />
            </Card>
          </>
        )
      )}

      {drill && <DrillDownDialog line={drill} asAt={asAt} onClose={() => setDrill(null)} />}
    </div>
  );
}

function BalanceBadge({ sheet }: { sheet: BalanceSheet }) {
  return sheet.balanced ? (
    <span className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-success-soft px-3 py-1 text-sm font-medium text-success">
      <CheckCircle2 className="size-4" aria-hidden /> Balanced
    </span>
  ) : (
    <span className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-danger-soft px-3 py-1 text-sm font-medium text-danger">
      <AlertTriangle className="size-4" aria-hidden /> Out of balance by {formatMoney(sheet.difference, sheet.currency)}
    </span>
  );
}

/** Assets composition donut and assets vs liabilities + equity bars. */
function Summary({ sheet }: { sheet: BalanceSheet }) {
  const { theme } = useTheme();
  const colors = theme === 'dark' ? SLOTS.dark : SLOTS.light;
  const t = sheet.totals;
  const otherAssets = t.totalAssets - t.currentAssets;
  const composition = [
    { name: 'Cash and bank', value: Math.max(0, t.cashAndBank) },
    { name: 'Receivables', value: Math.max(0, t.receivables) },
    { name: 'Inventory', value: Math.max(0, t.inventory) },
    { name: 'Other assets', value: Math.max(0, otherAssets) },
  ];
  const compositionTotal = composition.reduce((s, x) => s + x.value, 0);
  const bars = [
    { name: 'Assets', value: t.totalAssets, color: colors[0] },
    { name: 'Liabilities', value: t.totalLiabilities, color: colors[1] },
    { name: 'Equity', value: t.totalEquity, color: colors[2] },
  ];
  const max = Math.max(...bars.map((b) => Math.abs(b.value)), 1);
  return (
    <div className="grid gap-6 lg:grid-cols-2 print:hidden">
      <Card title="What the business owns">
        <div className="flex flex-col items-center gap-4 sm:flex-row">
          <div className="relative size-44 shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={composition} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="100%" stroke="var(--card)" strokeWidth={2} isAnimationActive={false}>
                  {composition.map((c, i) => (
                    <Cell key={c.name} fill={colors[i]} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value: number, name: string) => [formatMoney(value, sheet.currency), name]}
                  contentStyle={{ background: 'var(--popover)', border: '1px solid var(--border)', borderRadius: 8, color: 'var(--foreground)' }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-9 text-center">
              <span className="text-xs text-muted-foreground">Total</span>
              <span className="text-xs font-semibold leading-tight tabular-nums">{formatMoney(t.totalAssets, sheet.currency)}</span>
            </div>
          </div>
          <ul className="w-full space-y-2 text-sm" aria-label="Assets by kind">
            {composition.map((c, i) => (
              <li key={c.name} className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2">
                  <span className="size-2.5 rounded-full" style={{ background: colors[i] }} aria-hidden />
                  {c.name}
                </span>
                <span className="tabular-nums">
                  <MoneyText value={c.value} />{' '}
                  <span className="text-muted-foreground">({compositionTotal ? Math.round((c.value / compositionTotal) * 100) : 0}%)</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </Card>
      <Card title="Owned against owed">
        <ul className="space-y-4" aria-label="Assets, liabilities and equity">
          {bars.map((b) => (
            <li key={b.name}>
              <div className="flex justify-between text-sm">
                <span>{b.name}</span>
                <MoneyText value={b.value} className="font-medium" tone={b.value < 0 ? 'danger' : undefined} />
              </div>
              <div className="mt-1.5 h-3 rounded-full bg-muted">
                <div className="h-3 rounded-full" style={{ width: `${(Math.abs(b.value) / max) * 100}%`, background: b.color }} />
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm text-muted-foreground">
          Liabilities and equity together pay for every asset: {formatMoney(t.liabilitiesAndEquity, sheet.currency)} ={' '}
          {formatMoney(t.totalAssets, sheet.currency)}.
        </p>
      </Card>
    </div>
  );
}

function Statement({ sheet, onDrill }: { sheet: BalanceSheet; onDrill: (line: BalanceSheetLine) => void }) {
  const comparing = Boolean(sheet.compareTo);
  const sides = useMemo(() => {
    const out: { side: string; sections: BalanceSheetSection[] }[] = [];
    for (const s of sheet.sections) {
      const last = out[out.length - 1];
      if (last && last.side === s.side) last.sections.push(s);
      else out.push({ side: s.side, sections: [s] });
    }
    return out;
  }, [sheet.sections]);
  const cols = comparing ? 4 : 2;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border text-xs uppercase tracking-wider text-muted-foreground">
            <th scope="col" className="px-5 py-2.5 text-left font-medium">
              <span className="sr-only">Line</span>
            </th>
            <th scope="col" className="px-5 py-2.5 text-right font-medium">
              {formatDate(sheet.asAt)}
            </th>
            {comparing && (
              <>
                <th scope="col" className="px-5 py-2.5 text-right font-medium">
                  {formatDate(sheet.compareTo)}
                </th>
                <th scope="col" className="hidden px-5 py-2.5 text-right font-medium sm:table-cell">
                  Change
                </th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {sides.map(({ side, sections }) => (
            <SideRows key={side} side={side} sections={sections} sheet={sheet} cols={cols} comparing={comparing} onDrill={onDrill} />
          ))}
          <TotalRow label="Total liabilities and equity" amount={sheet.totals.liabilitiesAndEquity} compare={sheet.compareTotals?.liabilitiesAndEquity} comparing={comparing} grand />
        </tbody>
      </table>
    </div>
  );
}

function SideRows({
  side,
  sections,
  sheet,
  cols,
  comparing,
  onDrill,
}: {
  side: string;
  sections: BalanceSheetSection[];
  sheet: BalanceSheet;
  cols: number;
  comparing: boolean;
  onDrill: (line: BalanceSheetLine) => void;
}) {
  return (
    <>
      <tr>
        <th scope="rowgroup" colSpan={cols} className="px-5 pb-1 pt-5 text-left text-base font-semibold text-foreground">
          {side === 'ASSETS' ? 'Assets' : side === 'LIABILITIES' ? 'Liabilities' : 'Equity'}
        </th>
      </tr>
      {sections.map((section) => (
        <SectionRows key={section.key} section={section} cols={cols} comparing={comparing} asAt={sheet.asAt} onDrill={onDrill} />
      ))}
      {side === 'ASSETS' && <TotalRow label="Total assets" amount={sheet.totals.totalAssets} compare={sheet.compareTotals?.totalAssets} comparing={comparing} grand />}
      {side === 'LIABILITIES' && <TotalRow label="Total liabilities" amount={sheet.totals.totalLiabilities} compare={sheet.compareTotals?.totalLiabilities} comparing={comparing} />}
    </>
  );
}

function SectionRows({
  section,
  cols,
  comparing,
  asAt,
  onDrill,
}: {
  section: BalanceSheetSection;
  cols: number;
  comparing: boolean;
  asAt: string;
  onDrill: (line: BalanceSheetLine) => void;
}) {
  return (
    <>
      <tr className={cn('bg-muted/40', section.key === 'equity' && 'hidden')}>
        <th scope="rowgroup" colSpan={cols} className="px-5 py-1.5 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {section.title}
        </th>
      </tr>
      {section.lines.map((line) => (
        <tr key={line.key} className="group border-b border-border/50">
          <th scope="row" className="py-2 pl-9 pr-5 text-left font-normal">
            {DRILLABLE(line.key) ? (
              <button type="button" onClick={() => onDrill(line)} className="inline-flex items-center gap-1 text-left hover:text-primary hover:underline">
                {line.label}
                <ChevronRight className="size-3.5 opacity-0 transition-opacity group-hover:opacity-60 print:hidden" aria-hidden />
              </button>
            ) : line.key === 'inventory' ? (
              <Link to={`/inventory?to=${asAt}`} className="inline-flex items-center gap-1 hover:text-primary hover:underline">
                {line.label}
                <ChevronRight className="size-3.5 opacity-0 transition-opacity group-hover:opacity-60 print:hidden" aria-hidden />
              </Link>
            ) : (
              line.label
            )}
            {line.note && <span className="block text-xs text-muted-foreground">{line.note}</span>}
          </th>
          <td className="px-5 py-2 text-right">
            <MoneyText value={line.amount} tone={line.amount < 0 ? 'danger' : undefined} />
          </td>
          {comparing && <CompareCells current={line.amount} previous={line.compareAmount ?? 0} />}
        </tr>
      ))}
      <tr className="border-b border-border">
        <th scope="row" className="px-5 py-2 text-left font-medium">
          Total {section.title.toLowerCase()}
        </th>
        <td className="px-5 py-2 text-right font-medium">
          <MoneyText value={section.total} />
        </td>
        {comparing && <CompareCells current={section.total} previous={section.compareTotal ?? 0} />}
      </tr>
    </>
  );
}

function TotalRow({ label, amount, compare, comparing, grand = false }: { label: string; amount: number; compare?: number | null; comparing: boolean; grand?: boolean }) {
  return (
    <tr className={cn('border-b border-border font-semibold', grand && 'bg-primary-soft text-primary-soft-foreground')}>
      <th scope="row" className="px-5 py-3 text-left">
        {label}
      </th>
      <td className="px-5 py-3 text-right">
        <MoneyText value={amount} />
      </td>
      {comparing && <CompareCells current={amount} previous={compare ?? 0} />}
    </tr>
  );
}

function CompareCells({ current, previous }: { current: number; previous: number }) {
  const change = current - previous;
  return (
    <>
      <td className="px-5 py-2 text-right text-muted-foreground">
        <MoneyText value={previous} />
      </td>
      <td className="hidden px-5 py-2 text-right sm:table-cell">
        <span className={cn('tabular-nums', change === 0 && 'text-muted-foreground')}>
          {change > 0 ? '+' : ''}
          <MoneyText value={change} />
        </span>
      </td>
    </>
  );
}

const SOURCE_LABELS: Record<string, string> = {
  SALE: 'Sale',
  SALE_VOID: 'Voided sale',
  PURCHASE: 'Purchase',
  PURCHASE_VOID: 'Voided purchase',
  RECEIVABLE_PAYMENT: 'Customer payment',
  PAYABLE_PAYMENT: 'Supplier payment',
  OPENING_BALANCES: 'Opening balance',
  OPENING_SETTLEMENT: 'Opening debt',
  EXPENSE: 'Expense',
  CAPITAL: 'Owner',
  LOAN: 'Loan',
  LOAN_REPAYMENT: 'Loan repayment',
};

function itemLink(item: DrillDownItem): string | null {
  if (!item.id) return null;
  if (item.source.startsWith('SALE') || item.source === 'RECEIVABLE_PAYMENT') return `/sales/${item.id}`;
  if (item.source.startsWith('PURCHASE') || item.source === 'PAYABLE_PAYMENT') return `/purchases/${item.id}`;
  return null;
}

/** What makes up a line: the open debts behind receivables or payables, or a cash account's movements. */
function DrillDownDialog({ line, asAt, onClose }: { line: BalanceSheetLine; asAt: string; onClose: () => void }) {
  const query = useQuery({ queryKey: accountingKeys.drillDown(line.key, asAt), queryFn: () => fetchDrillDown(line.key, asAt) });
  const d = query.data;
  const cash = line.key.startsWith('cash:');
  const items = cash ? [...(d?.items ?? [])].reverse() : (d?.items ?? []);
  return (
    <Modal open onClose={onClose} size="lg" title={`${line.label} as at ${formatDate(asAt)}`} description={<MoneyText value={line.amount} className="text-lg font-semibold text-foreground" />}>
      {query.isPending ? (
        <SkeletonRows rows={5} />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} compact />
      ) : (
        d && (
          <div className="space-y-3">
            {!cash && d.notItemised !== 0 && (
              <p className="rounded-lg bg-muted px-3 py-2 text-sm">
                Includes <MoneyText value={d.notItemised} className="font-medium" /> from before the app (opening balance, less what was settled).
              </p>
            )}
            {!cash && (
              <p className="text-sm">
                <Link to={line.key === 'receivables' ? '/debtors' : '/payables'} className="font-medium text-primary hover:underline">
                  Open {line.key === 'receivables' ? 'Debtors' : 'Payables'}
                </Link>{' '}
                <span className="text-muted-foreground">to record payments (shows today's balances).</span>
              </p>
            )}
            {items.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">Nothing to show.</p>
            ) : (
              <ul className="max-h-[55dvh] divide-y divide-border overflow-y-auto rounded-lg border border-border text-sm" aria-label={`${line.label} details`}>
                {items.map((item, i) => {
                  const to = itemLink(item);
                  const label = item.reference ?? SOURCE_LABELS[item.source] ?? item.source;
                  return (
                    <li key={`${item.id ?? item.source}-${i}`} className="flex items-start justify-between gap-3 px-3 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate font-medium">
                          {to ? (
                            <Link to={to} className="hover:text-primary hover:underline">
                              {label}
                            </Link>
                          ) : (
                            label
                          )}
                          {item.overdue && (
                            <Badge tone="red" className="ml-2">
                              Overdue
                            </Badge>
                          )}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {formatDate(item.date)}
                          {item.party ? ` · ${item.party}` : ''}
                          {item.dueDate ? ` · due ${formatDate(item.dueDate)}` : ''}
                        </p>
                      </div>
                      <div className="text-right">
                        <MoneyText value={item.amount} tone={cash && item.amount < 0 ? 'danger' : undefined} className="font-medium" />
                        {cash && item.runningBalance !== undefined && (
                          <p className="text-xs text-muted-foreground">
                            Balance <MoneyText value={item.runningBalance} />
                          </p>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )
      )}
    </Modal>
  );
}
