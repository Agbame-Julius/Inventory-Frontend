import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, ShoppingCart } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { DataTable, type Column } from '../../components/ui/DataTable';
import { DateRangePicker, type RangeValue } from '../../components/ui/DateRangePicker';
import { MoneyText } from '../../components/ui/MoneyText';
import { StatCard } from '../../components/ui/StatCard';
import { EmptyState, PageHeader } from '../../components/ui/States';
import { SelectField, TextField } from '../../components/ui/TextField';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { periodRange, todayIn } from '../../lib/dates';
import { formatDateTime, formatNumber } from '../../lib/format';
import { useAuth } from '../auth/AuthContext';
import { DEBT_FILTERS, type DebtFilter } from '../credit/api';
import { fetchSalesPersons, staffKeys } from '../staff/api';
import {
  fetchSales,
  fetchSalesTotals,
  PAYMENT_LABELS,
  PAYMENT_METHODS,
  saleKeys,
  type PaymentMethod,
  type SaleFilters,
  type SaleListItem,
  type SaleStatus,
} from './api';
import { ProductFilterField } from './ProductFilterField';
import { SaleRowBadge } from './SaleStatusBadge';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Tenant admin: every sale, with revenue, cost and profit for the chosen
 * filters. Links can preset filters: ?from=&to=&salesPersonId=&productId=&paymentMethod=&paymentStatus=
 * (the dashboard uses this).
 */
export function SalesPage() {
  const { user } = useAuth();
  const zone = user?.tenantTimezone;
  const today = todayIn(zone);
  const [params] = useSearchParams();
  const linkedFrom = params.get('from') ?? '';
  const linkedTo = params.get('to') ?? '';
  const linkedRange = DATE.test(linkedFrom) && DATE.test(linkedTo) && linkedFrom <= linkedTo;
  const linkedPayment = params.get('paymentMethod') ?? '';
  const linkedStatus = params.get('paymentStatus') ?? '';

  const [period, setPeriod] = useState<RangeValue>(
    linkedRange
      ? { choice: 'custom', range: { from: linkedFrom, to: linkedTo } }
      : { choice: 'today', range: periodRange('today', zone) },
  );
  const [salesPersonId, setSalesPersonId] = useState(params.get('salesPersonId') ?? '');
  const [productId, setProductId] = useState(params.get('productId') ?? '');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | ''>(
    (PAYMENT_METHODS as string[]).includes(linkedPayment) ? (linkedPayment as PaymentMethod) : '',
  );
  const [paymentStatus, setPaymentStatus] = useState<DebtFilter | ''>(
    DEBT_FILTERS.some((f) => f.value === linkedStatus) ? (linkedStatus as DebtFilter) : '',
  );
  const [status, setStatus] = useState<SaleStatus | ''>('');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search);
  const [page, setPage] = useState(0);

  const filters: SaleFilters = {
    ...(period.range ?? {}),
    salesPersonId,
    productId,
    paymentMethod,
    paymentStatus: paymentStatus === 'all' ? '' : paymentStatus,
    status,
    search: debouncedSearch,
  };

  const staff = useQuery({ queryKey: staffKeys.list('', 'all'), queryFn: () => fetchSalesPersons('', 'all') });
  const totals = useQuery({
    queryKey: saleKeys.totals(filters),
    queryFn: () => fetchSalesTotals(filters),
    placeholderData: keepPreviousData,
  });
  const sales = useQuery({
    queryKey: saleKeys.list(filters, page),
    queryFn: () => fetchSales(filters, page),
    placeholderData: keepPreviousData,
  });

  const resetPage = <T,>(set: (value: T) => void) => (value: T) => {
    set(value);
    setPage(0);
  };

  const columns: Column<SaleListItem>[] = [
    {
      key: 'sale',
      header: 'Sale',
      cell: (s) => (
        <span>
          <span className="block">#{s.saleNumber}</span>
          <span className="block text-xs font-normal text-muted-foreground">{formatDateTime(s.soldAt, zone)}</span>
        </span>
      ),
    },
    {
      key: 'customer',
      header: 'Customer',
      cell: (s) => (s.customerName ? <span className="font-medium">{s.customerName}</span> : <span className="text-muted-foreground">—</span>),
    },
    { key: 'seller', header: 'Sold by', cell: (s) => s.salesPersonName },
    {
      key: 'payment',
      header: 'Payment',
      cell: (s) => (
        <span>
          {PAYMENT_LABELS[s.paymentMethod]}
          <span className="block text-xs text-muted-foreground">
            {s.lineCount} {s.lineCount === 1 ? 'item' : 'items'}
          </span>
        </span>
      ),
    },
    {
      key: 'total',
      header: 'Total',
      align: 'right',
      cell: (s) => <MoneyText value={s.totalAmount} strike={s.status === 'VOIDED'} className="font-medium" />,
    },
    {
      key: 'profit',
      header: 'Profit',
      align: 'right',
      cell: (s) => (s.status === 'VOIDED' ? <span className="text-muted-foreground">—</span> : <MoneyText value={s.totalProfit} tone="muted" />),
    },
    { key: 'status', header: 'Status', cell: (s) => <SaleRowBadge sale={s} /> },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sales"
        description="Every sale in your business. Voided sales stay listed but are not counted."
        actions={
          <Button asChild>
            <Link to="/sell">
              <ShoppingCart aria-hidden />
              New sale
            </Link>
          </Button>
        }
      />

      <Card>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="mb-1.5 text-sm font-medium">Period</p>
            <DateRangePicker
              value={period}
              onChange={resetPage(setPeriod)}
              options={['today', 'yesterday', 'week', 'month', 'last30']}
              allowAll
              today={today}
              timeZone={zone}
              className="w-full"
            />
          </div>
          <SelectField label="Sold by" value={salesPersonId} onChange={(e) => resetPage(setSalesPersonId)(e.target.value)}>
            <option value="">Everyone</option>
            {user && <option value={user.id}>{user.fullName} (you)</option>}
            {staff.data?.content.map((p) => (
              <option key={p.id} value={p.id}>
                {p.fullName}
                {p.active ? '' : ' (inactive)'}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Payment method"
            value={paymentMethod}
            onChange={(e) => resetPage(setPaymentMethod)(e.target.value as PaymentMethod | '')}
          >
            <option value="">Any</option>
            {PAYMENT_METHODS.map((m) => (
              <option key={m} value={m}>
                {PAYMENT_LABELS[m]}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Payment status"
            value={paymentStatus}
            onChange={(e) => resetPage(setPaymentStatus)(e.target.value as DebtFilter | '')}
          >
            <option value="">Any</option>
            {DEBT_FILTERS.filter((f) => f.value !== 'all').map((f) => (
              <option key={f.value} value={f.value}>
                {f.label}
              </option>
            ))}
          </SelectField>
          <ProductFilterField value={productId} onChange={resetPage(setProductId)} />
          <SelectField label="Status" value={status} onChange={(e) => resetPage(setStatus)(e.target.value as SaleStatus | '')}>
            <option value="">Any</option>
            <option value="COMPLETED">Completed</option>
            <option value="VOIDED">Voided</option>
          </SelectField>
          <TextField
            label="Sale number"
            type="search"
            inputMode="numeric"
            placeholder="e.g. 245"
            leading={<Search aria-hidden />}
            value={search}
            onChange={(e) => resetPage(setSearch)(e.target.value)}
          />
        </div>
      </Card>

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Revenue" value={totals.data ? <MoneyText value={totals.data.totalAmount} /> : '—'} />
        <StatCard label="Cost" value={totals.data ? <MoneyText value={totals.data.totalCost} /> : '—'} />
        <StatCard label="Profit" value={totals.data ? <MoneyText value={totals.data.totalProfit} /> : '—'} />
        <StatCard
          label="Sales"
          value={totals.data ? formatNumber(totals.data.saleCount) : '—'}
          note={totals.data && totals.data.voidedCount > 0 ? `${formatNumber(totals.data.voidedCount)} voided` : undefined}
        />
      </dl>

      <DataTable
        label="Sales"
        columns={columns}
        rows={sales.data?.content}
        rowKey={(s) => s.id}
        rowHref={(s) => `/sales/${s.id}`}
        loading={sales.isFetching}
        error={sales.isError ? sales.error : undefined}
        onRetry={() => void sales.refetch()}
        empty={<EmptyState title="No sales match these filters" />}
        page={
          sales.data && {
            number: sales.data.page,
            totalPages: sales.data.totalPages,
            totalElements: sales.data.totalElements,
            onChange: setPage,
          }
        }
        mobileCard={(s) => (
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="flex items-center gap-2 font-medium">
                Sale #{s.saleNumber} <SaleRowBadge sale={s} />
              </p>
              <p className="mt-0.5 truncate text-sm text-muted-foreground">
                {formatDateTime(s.soldAt, zone)} · {PAYMENT_LABELS[s.paymentMethod]} · {s.salesPersonName}
              </p>
              {s.customerName && <p className="truncate text-sm">{s.customerName}</p>}
            </div>
            <div className="shrink-0 text-right">
              <MoneyText value={s.totalAmount} strike={s.status === 'VOIDED'} className="font-semibold" />
              {s.totalProfit !== undefined && s.totalProfit !== null && s.status !== 'VOIDED' && (
                <p className="text-xs text-muted-foreground">
                  profit <MoneyText value={s.totalProfit} />
                </p>
              )}
            </div>
          </div>
        )}
      />
    </div>
  );
}
