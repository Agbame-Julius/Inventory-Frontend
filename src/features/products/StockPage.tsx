import { useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { DateRangeFilter, resolveRange, type RangeChoice } from '../../components/ui/DateRangeFilter';
import { Pagination } from '../../components/ui/Pagination';
import { SortHeader, type SortDirection } from '../../components/ui/SortHeader';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '../../components/ui/States';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { formatDay, todayIn } from '../../lib/dates';
import { formatQuantity } from '../../lib/format';
import { useAuth } from '../auth/AuthContext';
import {
  downloadStockCsv,
  fetchLedger,
  fetchStockReport,
  productKeys,
  stockKeys,
  type StockReportParams,
  type StockReportRow,
  type StockReportSort,
} from './api';
import { MovementList } from './MovementList';
import { StockAdjustDialog, type AdjustableProduct } from './StockAdjustDialog';
import { StockStatusBadge } from './StockStatusBadge';

/** A signed number with its sign shown, e.g. "+5", "−2", "0". */
function signed(value: number, unit?: string): string {
  const n = Number(value);
  const text = formatQuantity(Math.abs(n), unit);
  return n > 0 ? `+${text}` : n < 0 ? `−${text}` : text;
}

/**
 * Stock over a period for every product, rebuilt from the stock ledger:
 * opening (just before the first day) + purchased − sold + adjustments =
 * closing (end of the last day). For a period ending today, closing is the
 * stock on hand. Links can preset the low-stock filter: /stock?low=1.
 */
export function StockPage() {
  const { user } = useAuth();
  const zone = user?.tenantTimezone;
  const today = todayIn(zone);
  const queryClient = useQueryClient();
  const [params] = useSearchParams();
  const [choice, setChoice] = useState<RangeChoice>('month');
  const [custom, setCustom] = useState({ from: `${today.slice(0, 8)}01`, to: today });
  const [search, setSearch] = useState('');
  const [lowOnly, setLowOnly] = useState(params.get('low') === '1');
  const [sort, setSort] = useState<{ column: StockReportSort; direction: SortDirection }>({
    column: 'name',
    direction: 'asc',
  });
  const [page, setPage] = useState(0);
  const [ledgerPage, setLedgerPage] = useState(0);
  const [adjusting, setAdjusting] = useState<AdjustableProduct | null>(null);
  const debouncedSearch = useDebouncedValue(search.trim());

  const range = resolveRange(choice, custom, zone);
  const reportParams: StockReportParams | null = range
    ? { ...range, search: debouncedSearch, lowOnly, sort: `${sort.column},${sort.direction}`, page, size: 50 }
    : null;
  const report = useQuery({
    queryKey: stockKeys.report(reportParams!),
    queryFn: () => fetchStockReport(reportParams!),
    placeholderData: keepPreviousData,
    enabled: reportParams !== null,
  });
  const ledger = useQuery({
    queryKey: productKeys.ledger(ledgerPage),
    queryFn: () => fetchLedger(ledgerPage),
    placeholderData: keepPreviousData,
  });
  const csv = useMutation({
    mutationFn: () => downloadStockCsv(reportParams!),
    onError: () => toast.error('Could not export the report'),
  });

  const reset = <T,>(set: (value: T) => void) => (value: T) => {
    set(value);
    setPage(0);
  };
  const header = (label: string, column: StockReportSort, align: 'left' | 'right' = 'right') => (
    <SortHeader
      label={label}
      column={column}
      sort={sort}
      onSort={reset(setSort)}
      align={align}
      firstDirection={column === 'name' ? 'asc' : 'desc'}
    />
  );
  const shown = report.data && range ? report.data : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Stock"
        description="What came in and went out over a period, from the stock history."
        actions={
          <Button variant="secondary" loading={csv.isPending} disabled={!reportParams} onClick={() => csv.mutate()}>
            Export CSV
          </Button>
        }
      />

      <DateRangeFilter
        choice={choice}
        options={['today', 'week', 'month']}
        custom={custom}
        today={today}
        onChoice={reset(setChoice)}
        onCustom={reset(setCustom)}
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <input
          type="search"
          value={search}
          onChange={(e) => reset(setSearch)(e.target.value)}
          placeholder="Search name or SKU"
          aria-label="Search products"
          className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-base sm:w-80 sm:text-sm"
        />
        <label className="flex min-h-11 items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            className="h-4 w-4"
            checked={lowOnly}
            onChange={(e) => reset(setLowOnly)(e.target.checked)}
          />
          Show low stock only
        </label>
      </div>

      {range === null && <EmptyState title="Choose a valid date range" />}
      {range && report.isPending && <LoadingState />}
      {report.isError && <ErrorState error={report.error} onRetry={() => void report.refetch()} />}
      {shown && shown.rows.content.length === 0 && (
        <EmptyState title={lowOnly || debouncedSearch ? 'No products match these filters' : 'No products yet'} />
      )}
      {shown && shown.rows.content.length > 0 && (
        <div>
          <p className="mb-2 text-sm text-slate-500">
            Opening is the stock at the start of {formatDay(shown.from)}; closing is at the end of {formatDay(shown.to)}.
          </p>
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full min-w-[60rem] text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <tr>
                  {header('Product', 'name', 'left')}
                  {header('Opening', 'opening')}
                  {header('Purchased', 'purchased')}
                  {header('Sold', 'sold')}
                  {header('Adjustments', 'adjusted')}
                  {header('Closing', 'closing')}
                  {header('Current stock', 'currentStock')}
                  <th scope="col" className="px-3 py-2.5">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {shown.rows.content.map((row) => (
                  <ReportRow key={row.productId} row={row} onAdjust={setAdjusting} />
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={shown.rows.page}
            totalPages={shown.rows.totalPages}
            totalElements={shown.rows.totalElements}
            onPageChange={setPage}
          />
        </div>
      )}

      <Card title="Stock history" description="Every purchase, sale, void and adjustment, newest first.">
        {ledger.isPending && <LoadingState />}
        {ledger.isError && <ErrorState error={ledger.error} onRetry={() => void ledger.refetch()} />}
        {ledger.isSuccess && ledger.data.content.length === 0 && <EmptyState title="No stock changes yet" />}
        {ledger.isSuccess && ledger.data.content.length > 0 && (
          <>
            <MovementList movements={ledger.data.content} showProduct />
            <Pagination
              page={ledger.data.page}
              totalPages={ledger.data.totalPages}
              totalElements={ledger.data.totalElements}
              onPageChange={setLedgerPage}
            />
          </>
        )}
      </Card>

      <StockAdjustDialog
        product={adjusting}
        onClose={() => setAdjusting(null)}
        onSaved={(result) => {
          void queryClient.invalidateQueries({ queryKey: stockKeys.all });
          void queryClient.invalidateQueries({ queryKey: productKeys.all });
          setAdjusting(null);
          toast.success(`${result.productName}: stock is now ${formatQuantity(result.stockQuantity, result.unit)}`);
        }}
      />
    </div>
  );
}

function ReportRow({ row, onAdjust }: { row: StockReportRow; onAdjust: (product: AdjustableProduct) => void }) {
  return (
    <tr className="hover:bg-slate-50">
      <td className="px-3 py-3">
        <Link to={`/products/${row.productId}`} className="font-medium text-slate-900 hover:text-brand-700 hover:underline">
          {row.productName}
        </Link>
        <div className="mt-0.5 text-xs text-slate-500">
          {row.sku}
          {row.categoryName ? ` · ${row.categoryName}` : ''}
        </div>
      </td>
      <td className="px-3 py-3 text-right tabular-nums">{formatQuantity(row.opening)}</td>
      <td className="px-3 py-3 text-right tabular-nums text-emerald-700">{signed(row.purchased)}</td>
      <td className="px-3 py-3 text-right tabular-nums text-sky-700">{formatQuantity(row.sold)}</td>
      <td className="px-3 py-3 text-right tabular-nums text-amber-800">{signed(row.adjusted)}</td>
      <td className="px-3 py-3 text-right font-medium tabular-nums">{formatQuantity(row.closing, row.unit)}</td>
      <td className="px-3 py-3 text-right">
        <div className="tabular-nums">{formatQuantity(row.currentStock, row.unit)}</div>
        <StockStatusBadge product={row} />
      </td>
      <td className="px-3 py-3 text-right">
        {!row.archived && (
          <button
            type="button"
            onClick={() =>
              onAdjust({ id: row.productId, name: row.productName, unit: row.unit, stockQuantity: row.currentStock })
            }
            className="min-h-9 rounded-lg px-2 font-medium text-brand-700 hover:bg-brand-50"
            aria-label={`Adjust stock of ${row.productName}`}
          >
            Adjust
          </button>
        )}
      </td>
    </tr>
  );
}
