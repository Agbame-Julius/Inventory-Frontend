import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Ban, HandCoins, Package, Search } from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { DataTable, type Column } from '../../components/ui/DataTable';
import { DateRangePicker, type RangeValue } from '../../components/ui/DateRangePicker';
import { MoneyText } from '../../components/ui/MoneyText';
import { StatCard } from '../../components/ui/StatCard';
import { EmptyState } from '../../components/ui/States';
import { SelectField, TextField } from '../../components/ui/TextField';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { formatDay, periodRange, todayIn } from '../../lib/dates';
import { formatDate, formatNumber } from '../../lib/format';
import { useAuth } from '../auth/AuthContext';
import { DEBT_FILTERS, type DebtFilter } from '../credit/api';
import {
  fetchPurchases,
  fetchPurchaseSummary,
  purchaseKeys,
  type PurchaseFilters,
  type PurchaseListItem,
  type PurchaseStatusFilter,
} from './api';
import { PurchasePaymentBadge } from './PurchaseStatusBadge';

/** Supplier invoices by invoice date. Totals leave voided purchases out. */
export function PurchaseHistoryTab() {
  const { user } = useAuth();
  const zone = user?.tenantTimezone;
  const today = todayIn(zone);
  const [period, setPeriod] = useState<RangeValue>({ choice: 'month', range: periodRange('month', zone) });
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<PurchaseStatusFilter>('all');
  const [paymentStatus, setPaymentStatus] = useState<DebtFilter>('all');
  const [page, setPage] = useState(0);
  const debouncedSearch = useDebouncedValue(search.trim());

  const range = period.range;
  const filters: PurchaseFilters = { ...(range ?? {}), search: debouncedSearch, status, paymentStatus };
  const summary = useQuery({
    queryKey: purchaseKeys.summary(range?.from, range?.to),
    queryFn: () => fetchPurchaseSummary(range?.from, range?.to),
    placeholderData: keepPreviousData,
  });
  const purchases = useQuery({
    queryKey: purchaseKeys.list(filters, page),
    queryFn: () => fetchPurchases(filters, page),
    placeholderData: keepPreviousData,
  });
  const reset = <T,>(set: (value: T) => void) => (value: T) => {
    set(value);
    setPage(0);
  };
  const s = summary.data;

  const columns: Column<PurchaseListItem>[] = [
    {
      key: 'invoice',
      header: 'Invoice',
      cell: (p) => (
        <span>
          <span className="block">{p.invoiceNumber}</span>
          <span className="block text-xs font-normal text-muted-foreground">{formatDay(p.purchaseDate)}</span>
        </span>
      ),
    },
    { key: 'supplier', header: 'Supplier', cell: (p) => p.supplierName ?? <span className="text-muted-foreground">—</span> },
    { key: 'items', header: 'Items', align: 'right', cell: (p) => formatNumber(p.lineCount) },
    {
      key: 'cost',
      header: 'Total cost',
      align: 'right',
      cell: (p) => <MoneyText value={p.totalCost} strike={p.status === 'VOIDED'} className="font-medium" />,
    },
    {
      key: 'balance',
      header: 'Unpaid',
      align: 'right',
      cell: (p) =>
        p.status === 'VOIDED' || Number(p.balance) === 0 ? (
          <span className="text-muted-foreground">—</span>
        ) : (
          <MoneyText value={p.balance} tone="danger" />
        ),
    },
    {
      key: 'due',
      header: 'Due',
      cell: (p) => (p.dueDate && p.status !== 'VOIDED' ? formatDate(p.dueDate) : <span className="text-muted-foreground">—</span>),
    },
    {
      key: 'payment',
      header: 'Payment',
      cell: (p) => (
        <span className="flex flex-col items-start gap-1">
          <PurchasePaymentBadge purchase={p} />
          <span className="text-xs text-muted-foreground">{p.paymentType === 'CREDIT' ? 'On credit' : 'Paid now'}</span>
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <Card>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="mb-1.5 text-sm font-medium">Invoice date</p>
            <DateRangePicker
              value={period}
              onChange={reset(setPeriod)}
              options={['today', 'yesterday', 'week', 'month', 'last30']}
              allowAll
              today={today}
              timeZone={zone}
              label="Invoice date"
              className="w-full"
            />
          </div>
          <TextField
            label="Search"
            type="search"
            placeholder="Invoice number or supplier"
            leading={<Search aria-hidden />}
            value={search}
            onChange={(e) => reset(setSearch)(e.target.value)}
          />
          <SelectField label="Payment status" value={paymentStatus} onChange={(e) => reset(setPaymentStatus)(e.target.value as DebtFilter)}>
            {DEBT_FILTERS.map((f) => (
              <option key={f.value} value={f.value}>
                {f.value === 'outstanding' ? 'Unpaid (outstanding)' : f.label}
              </option>
            ))}
          </SelectField>
          <SelectField label="Status" value={status} onChange={(e) => reset(setStatus)(e.target.value as PurchaseStatusFilter)}>
            <option value="all">Recorded and voided</option>
            <option value="recorded">Recorded only</option>
            <option value="voided">Voided only</option>
          </SelectField>
        </div>
      </Card>

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Purchases"
          icon={Package}
          value={s ? formatNumber(s.purchaseCount) : '—'}
          note={s && s.voidedCount > 0 ? `${formatNumber(s.voidedCount)} voided, not counted` : undefined}
        />
        <StatCard label="Total cost" value={s ? <MoneyText value={s.totalCost} /> : '—'} note={s ? <>Selling value <MoneyText value={s.totalSelling} /></> : undefined} />
        <StatCard label="Expected profit" tone="success" value={s ? <MoneyText value={s.expectedProfit} /> : '—'} />
        <StatCard
          label="Unpaid on these purchases"
          icon={HandCoins}
          tone={s && Number(s.overdueAmount) > 0 ? 'danger' : s && Number(s.unpaidAmount) > 0 ? 'warning' : 'default'}
          value={s ? <MoneyText value={s.unpaidAmount} /> : '—'}
          note={s && Number(s.overdueAmount) > 0 ? <><MoneyText value={s.overdueAmount} /> overdue</> : 'Owed to suppliers'}
          to="/payables"
        />
      </dl>

      <DataTable
        label="Purchases"
        columns={columns}
        rows={purchases.data?.content}
        rowKey={(p) => p.id}
        rowHref={(p) => `/purchases/${p.id}`}
        loading={purchases.isFetching}
        error={purchases.isError ? purchases.error : undefined}
        onRetry={() => void purchases.refetch()}
        empty={
          <EmptyState icon={Package} title="No purchases match these filters">
            Record a purchase with “New purchase”.
          </EmptyState>
        }
        page={
          purchases.data && {
            number: purchases.data.page,
            totalPages: purchases.data.totalPages,
            totalElements: purchases.data.totalElements,
            onChange: setPage,
          }
        }
        mobileCard={(p) => (
          <div>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 truncate font-medium">
                  {p.status === 'VOIDED' && <Ban className="size-4 text-muted-foreground" aria-hidden />}
                  {p.invoiceNumber}
                </p>
                <p className="truncate text-sm text-muted-foreground">
                  {formatDay(p.purchaseDate)}
                  {p.supplierName && ` · ${p.supplierName}`}
                </p>
              </div>
              <PurchasePaymentBadge purchase={p} />
            </div>
            <div className="mt-2 flex justify-between text-sm">
              <span className="text-muted-foreground">
                {formatNumber(p.lineCount)} {p.lineCount === 1 ? 'item' : 'items'}
              </span>
              <span className="text-right">
                <MoneyText value={p.totalCost} strike={p.status === 'VOIDED'} className="font-semibold" />
                {p.status !== 'VOIDED' && Number(p.balance) > 0 && (
                  <span className="block text-xs text-danger">
                    <MoneyText value={p.balance} /> unpaid
                  </span>
                )}
              </span>
            </div>
          </div>
        )}
      />
    </div>
  );
}
