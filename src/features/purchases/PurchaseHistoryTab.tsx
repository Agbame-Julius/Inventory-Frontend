import { Fragment, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { DateRangeFilter, resolveRange, type RangeChoice } from '../../components/ui/DateRangeFilter';
import { Pagination } from '../../components/ui/Pagination';
import { Stat } from '../../components/ui/Stat';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { formatDay, todayIn } from '../../lib/dates';
import { formatMoney, formatNumber } from '../../lib/format';
import { useAuth } from '../auth/AuthContext';
import {
  fetchPurchase,
  fetchPurchases,
  fetchPurchaseSummary,
  purchaseKeys,
  type PurchaseFilters,
  type PurchaseStatusFilter,
} from './api';
import { PurchaseLines } from './PurchaseLines';
import { PurchaseStatusBadge } from './PurchaseStatusBadge';

const selectClass = 'min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm';

/** Supplier invoices by invoice date. Totals leave voided purchases out. */
export function PurchaseHistoryTab() {
  const { user } = useAuth();
  const zone = user?.tenantTimezone;
  const currency = user?.currencyCode;
  const today = todayIn(zone);
  const [choice, setChoice] = useState<RangeChoice>('today');
  const [custom, setCustom] = useState({ from: today, to: today });
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<PurchaseStatusFilter>('all');
  const [page, setPage] = useState(0);
  const [expanded, setExpanded] = useState<string | null>(null);
  const debouncedSearch = useDebouncedValue(search.trim());

  const range = resolveRange(choice, custom, zone);
  const filters: PurchaseFilters = { ...(range ?? {}), search: debouncedSearch, status };
  const summary = useQuery({
    queryKey: purchaseKeys.summary(range?.from, range?.to),
    queryFn: () => fetchPurchaseSummary(range?.from, range?.to),
    placeholderData: keepPreviousData,
    enabled: range !== null,
  });
  const purchases = useQuery({
    queryKey: purchaseKeys.list(filters, page),
    queryFn: () => fetchPurchases(filters, page),
    placeholderData: keepPreviousData,
    enabled: range !== null,
  });
  const reset = <T,>(set: (value: T) => void) => (value: T) => {
    set(value);
    setPage(0);
  };

  return (
    <div className="space-y-6">
      <DateRangeFilter
        choice={choice}
        options={['today', 'yesterday', 'week', 'month']}
        custom={custom}
        today={today}
        onChoice={reset(setChoice)}
        onCustom={reset(setCustom)}
      />

      {range && (
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat
            label="Purchases"
            value={summary.data ? formatNumber(summary.data.purchaseCount) : '—'}
            note={summary.data && summary.data.voidedCount > 0 ? `${formatNumber(summary.data.voidedCount)} voided, not counted` : undefined}
          />
          <Stat label="Total cost" value={summary.data ? formatMoney(summary.data.totalCost, currency) : '—'} />
          <Stat label="Total selling value" value={summary.data ? formatMoney(summary.data.totalSelling, currency) : '—'} />
          <Stat label="Expected profit" value={summary.data ? formatMoney(summary.data.expectedProfit, currency) : '—'} />
        </dl>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <input
          type="search"
          value={search}
          onChange={(e) => reset(setSearch)(e.target.value)}
          placeholder="Search invoice number or supplier"
          aria-label="Search purchases"
          className={`${selectClass} sm:col-span-2`}
        />
        <select
          aria-label="Status"
          value={status}
          onChange={(e) => reset(setStatus)(e.target.value as PurchaseStatusFilter)}
          className={selectClass}
        >
          <option value="all">Recorded and voided</option>
          <option value="recorded">Recorded only</option>
          <option value="voided">Voided only</option>
        </select>
      </div>

      {range === null && <EmptyState title="Choose a valid date range" />}
      {range && purchases.isPending && <LoadingState />}
      {purchases.isError && <ErrorState error={purchases.error} onRetry={() => void purchases.refetch()} />}
      {range && purchases.isSuccess && purchases.data.content.length === 0 && (
        <EmptyState title="No purchases in this period">Record a purchase with “New Purchase”.</EmptyState>
      )}
      {range && purchases.isSuccess && purchases.data.content.length > 0 && (
        <div>
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full min-w-[48rem] text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <tr>
                  <th scope="col" className="px-3 py-2.5 text-left font-medium">
                    Date
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-left font-medium">
                    Invoice
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right font-medium">
                    Items
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right font-medium">
                    Total cost
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right font-medium">
                    Total selling
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-left font-medium">
                    Status
                  </th>
                  <th scope="col" className="px-3 py-2.5">
                    <span className="sr-only">Details</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {purchases.data.content.map((p) => {
                  const open = expanded === p.id;
                  return (
                    <Fragment key={p.id}>
                      <tr className={p.status === 'VOIDED' ? 'text-slate-400' : ''}>
                        <td className="whitespace-nowrap px-3 py-3">{formatDay(p.purchaseDate)}</td>
                        <td className="px-3 py-3">
                          <Link to={`/purchases/${p.id}`} className="font-medium text-slate-900 hover:text-brand-700 hover:underline">
                            {p.invoiceNumber}
                          </Link>
                          {p.supplierName && <div className="text-xs text-slate-500">{p.supplierName}</div>}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums">{formatNumber(p.lineCount)}</td>
                        <td className="px-3 py-3 text-right tabular-nums">{formatMoney(p.totalCost, currency)}</td>
                        <td className="px-3 py-3 text-right tabular-nums">{formatMoney(p.totalSelling, currency)}</td>
                        <td className="px-3 py-3">
                          <PurchaseStatusBadge status={p.status} />
                        </td>
                        <td className="px-3 py-3 text-right">
                          <button
                            type="button"
                            aria-expanded={open}
                            aria-controls={`lines-${p.id}`}
                            onClick={() => setExpanded(open ? null : p.id)}
                            className="min-h-9 rounded-lg px-2 font-medium text-brand-700 hover:bg-brand-50"
                          >
                            {open ? 'Hide items' : 'Show items'}
                          </button>
                        </td>
                      </tr>
                      {open && (
                        <tr id={`lines-${p.id}`}>
                          <td colSpan={7} className="bg-slate-50 px-4 py-3">
                            <ExpandedLines purchaseId={p.id} currency={currency} />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination
            page={purchases.data.page}
            totalPages={purchases.data.totalPages}
            totalElements={purchases.data.totalElements}
            onPageChange={setPage}
          />
        </div>
      )}
    </div>
  );
}

function ExpandedLines({ purchaseId, currency }: { purchaseId: string; currency?: string }) {
  const purchase = useQuery({ queryKey: purchaseKeys.detail(purchaseId), queryFn: () => fetchPurchase(purchaseId) });
  if (purchase.isPending) {
    return <LoadingState />;
  }
  if (purchase.isError) {
    return <ErrorState error={purchase.error} onRetry={() => void purchase.refetch()} />;
  }
  return <PurchaseLines items={purchase.data.items} currency={currency} />;
}
