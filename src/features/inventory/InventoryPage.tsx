import { useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Download, History, Search, SlidersHorizontal, Warehouse } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { MoneyText } from '../../components/ui/MoneyText';
import { Card } from '../../components/ui/Card';
import { DataTable, type Column } from '../../components/ui/DataTable';
import { DateRangePicker, type RangeValue } from '../../components/ui/DateRangePicker';
import { DropdownMenuItem, DropdownMenuLink, RowActions } from '../../components/ui/DropdownMenu';
import { Pagination } from '../../components/ui/Pagination';
import { SkeletonRows } from '../../components/ui/Skeleton';
import { type SortDirection } from '../../components/ui/SortHeader';
import { EmptyState, ErrorState, PageHeader } from '../../components/ui/States';
import { TextField } from '../../components/ui/TextField';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { formatDay, periodRange, todayIn } from '../../lib/dates';
import { formatQuantity } from '../../lib/format';
import { useAuth } from '../auth/AuthContext';
import {
  downloadInventoryCsv,
  fetchLedger,
  fetchInventoryReport,
  productKeys,
  inventoryKeys,
  type InventoryReportParams,
  type InventoryReportRow,
  type InventoryReportSort,
} from '../products/api';
import { MovementList } from '../products/MovementList';
import { InventoryAdjustDialog, type AdjustableProduct } from './InventoryAdjustDialog';
import { StockStatusBadge } from '../products/StockStatusBadge';

/** A signed number with its sign shown, e.g. "+5", "−2", "0". */
function signed(value: number, unit?: string): string {
  const n = Number(value);
  const text = formatQuantity(Math.abs(n), unit);
  return n > 0 ? `+${text}` : n < 0 ? `−${text}` : text;
}

/**
 * Inventory over a period for every product, rebuilt from the stock ledger:
 * opening (just before the first day) + purchased − sold + adjustments =
 * closing (end of the last day). For a period ending today, closing is the
 * stock on hand. Links can preset the low-stock filter: /inventory?low=1.
 */
export function InventoryPage() {
  const { user } = useAuth();
  const zone = user?.tenantTimezone;
  const today = todayIn(zone);
  const queryClient = useQueryClient();
  const [params] = useSearchParams();
  // /inventory?to=YYYY-MM-DD (from the balance sheet) shows that month up to that day.
  const asAt = params.get('to');
  const [period, setPeriod] = useState<RangeValue>(
    asAt && /^\d{4}-\d{2}-\d{2}$/.test(asAt)
      ? { choice: 'custom', range: { from: `${asAt.slice(0, 8)}01`, to: asAt } }
      : { choice: 'month', range: periodRange('month', zone) },
  );
  const [search, setSearch] = useState('');
  const [lowOnly, setLowOnly] = useState(params.get('low') === '1');
  const [sort, setSort] = useState<{ column: InventoryReportSort; direction: SortDirection }>({
    column: 'name',
    direction: 'asc',
  });
  const [page, setPage] = useState(0);
  const [ledgerPage, setLedgerPage] = useState(0);
  const [adjusting, setAdjusting] = useState<AdjustableProduct | null>(null);
  const debouncedSearch = useDebouncedValue(search.trim());

  const range = period.range ?? { from: today, to: today };
  const reportParams: InventoryReportParams = {
    ...range,
    search: debouncedSearch,
    lowOnly,
    sort: `${sort.column},${sort.direction}`,
    page,
    size: 50,
  };
  const report = useQuery({
    queryKey: inventoryKeys.report(reportParams),
    queryFn: () => fetchInventoryReport(reportParams),
    placeholderData: keepPreviousData,
  });
  const ledger = useQuery({
    queryKey: productKeys.ledger(ledgerPage),
    queryFn: () => fetchLedger(ledgerPage),
    placeholderData: keepPreviousData,
  });
  const csv = useMutation({
    mutationFn: () => downloadInventoryCsv(reportParams),
    onError: () => toast.error('Could not export the report'),
  });

  const reset = <T,>(set: (value: T) => void) => (value: T) => {
    set(value);
    setPage(0);
  };
  const shown = report.data;

  const columns: Column<InventoryReportRow>[] = [
    {
      key: 'name',
      header: 'Product',
      sortable: true,
      cell: (row) => (
        <span>
          <span className="block">{row.productName}</span>
          <span className="block text-xs font-normal text-muted-foreground">
            {row.sku}
            {row.categoryName ? ` · ${row.categoryName}` : ''}
          </span>
        </span>
      ),
    },
    { key: 'opening', header: 'Opening', align: 'right', sortable: true, cell: (row) => formatQuantity(row.opening) },
    {
      key: 'purchased',
      header: 'Purchased',
      align: 'right',
      sortable: true,
      cell: (row) => <span className="text-success">{signed(row.purchased)}</span>,
    },
    { key: 'sold', header: 'Sold', align: 'right', sortable: true, cell: (row) => <span className="text-info">{formatQuantity(row.sold)}</span> },
    {
      key: 'adjusted',
      header: 'Adjustments',
      align: 'right',
      sortable: true,
      cell: (row) => <span className="text-warning">{signed(row.adjusted)}</span>,
    },
    {
      key: 'closing',
      header: 'Closing',
      align: 'right',
      sortable: true,
      cell: (row) => <span className="font-medium">{formatQuantity(row.closing, row.unit)}</span>,
    },
    {
      key: 'closingValue',
      header: 'Closing value',
      align: 'right',
      cell: (row) => <MoneyText value={row.closingValue ?? 0} />,
    },
    {
      key: 'currentStock',
      header: 'Current stock',
      align: 'right',
      sortable: true,
      cell: (row) => (
        <span className="inline-flex flex-col items-end gap-1">
          <span>{formatQuantity(row.currentStock, row.unit)}</span>
          <StockStatusBadge product={row} />
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Inventory"
        description="What came in and went out over a period, from the stock history."
        actions={
          <Button variant="secondary" loading={csv.isPending} onClick={() => csv.mutate()}>
            <Download aria-hidden />
            Export CSV
          </Button>
        }
      />

      <Card>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:items-end">
          <div>
            <p className="mb-1.5 text-sm font-medium">Period</p>
            <DateRangePicker
              value={period}
              onChange={reset(setPeriod)}
              options={['today', 'week', 'month', 'last30']}
              today={today}
              timeZone={zone}
              className="w-full"
            />
          </div>
          <TextField
            label="Search products"
            type="search"
            placeholder="Name or SKU"
            leading={<Search aria-hidden />}
            value={search}
            onChange={(e) => reset(setSearch)(e.target.value)}
          />
          <label className="flex min-h-11 items-center gap-2 text-sm text-foreground">
            <input
              type="checkbox"
              className="size-4 accent-[var(--primary)]"
              checked={lowOnly}
              onChange={(e) => reset(setLowOnly)(e.target.checked)}
            />
            Show low stock only
          </label>
        </div>
      </Card>

      {shown && (
        <p className="-mb-3 text-sm text-muted-foreground">
          Opening is the stock at the start of {formatDay(shown.from)}; closing is at the end of {formatDay(shown.to)}.
          {shown.closingValue !== undefined && (
            <>
              {' '}
              Closing value at cost: <MoneyText value={shown.closingValue} className="font-medium text-foreground" />.
            </>
          )}
        </p>
      )}
      <DataTable
        label="Inventory report"
        columns={columns}
        rows={shown?.rows.content}
        rowKey={(row) => row.productId}
        rowHref={(row) => `/products/${row.productId}`}
        sort={sort}
        onSort={(next) => reset(setSort)(next as { column: InventoryReportSort; direction: SortDirection })}
        rowActions={(row) => (
          <RowActions label={`Actions for ${row.productName}`}>
            {!row.archived && (
              <DropdownMenuItem
                onSelect={() =>
                  setAdjusting({ id: row.productId, name: row.productName, unit: row.unit, stockQuantity: row.currentStock })
                }
              >
                <SlidersHorizontal aria-hidden />
                Adjust stock
              </DropdownMenuItem>
            )}
            <DropdownMenuLink to={`/products/${row.productId}`}>
              <History aria-hidden />
              Product and history
            </DropdownMenuLink>
          </RowActions>
        )}
        loading={report.isFetching}
        error={report.isError ? report.error : undefined}
        onRetry={() => void report.refetch()}
        empty={
          <EmptyState icon={Warehouse} title={lowOnly || debouncedSearch ? 'No products match these filters' : 'No products yet'}>
            {!lowOnly && !debouncedSearch && (
              <>
                Products are added by recording a purchase. <Link to="/purchases/new" className="font-medium text-primary hover:underline">New purchase</Link>
              </>
            )}
          </EmptyState>
        }
        page={
          shown && {
            number: shown.rows.page,
            totalPages: shown.rows.totalPages,
            totalElements: shown.rows.totalElements,
            onChange: setPage,
          }
        }
        mobileCard={(row) => (
          <div>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate font-medium">{row.productName}</p>
                <p className="text-xs text-muted-foreground">{row.sku}</p>
              </div>
              <StockStatusBadge product={row} />
            </div>
            <dl className="mt-2 grid grid-cols-4 gap-2 text-xs">
              <div>
                <dt className="text-muted-foreground">Opening</dt>
                <dd className="tabular-nums">{formatQuantity(row.opening)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">In</dt>
                <dd className="tabular-nums text-success">{signed(row.purchased)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Sold</dt>
                <dd className="tabular-nums text-info">{formatQuantity(row.sold)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Now</dt>
                <dd className="font-medium tabular-nums">{formatQuantity(row.currentStock, row.unit)}</dd>
              </div>
            </dl>
          </div>
        )}
      />

      <Card title="Movement history" description="Every purchase, sale, void and adjustment, newest first.">
        {ledger.isPending && <SkeletonRows />}
        {ledger.isError && <ErrorState error={ledger.error} onRetry={() => void ledger.refetch()} compact />}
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

      <InventoryAdjustDialog
        product={adjusting}
        onClose={() => setAdjusting(null)}
        onSaved={(result) => {
          void queryClient.invalidateQueries({ queryKey: inventoryKeys.all });
          void queryClient.invalidateQueries({ queryKey: productKeys.all });
          setAdjusting(null);
          toast.success(`${result.productName}: stock is now ${formatQuantity(result.stockQuantity, result.unit)}`);
        }}
      />
    </div>
  );
}
