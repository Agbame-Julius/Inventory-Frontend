import { useState, type ReactNode } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { buttonClassName } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Pagination } from '../../components/ui/Pagination';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '../../components/ui/States';
import { TextField } from '../../components/ui/TextField';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { PERIOD_LABELS, periodRange, todayIn, type Period } from '../../lib/dates';
import { formatMoney, formatNumber } from '../../lib/format';
import { useAuth } from '../auth/AuthContext';
import { fetchSalesPersons, staffKeys } from '../staff/api';
import {
  fetchSales,
  fetchSalesTotals,
  PAYMENT_LABELS,
  PAYMENT_METHODS,
  saleKeys,
  type PaymentMethod,
  type SaleFilters,
  type SaleStatus,
} from './api';
import { ProductFilterField } from './ProductFilterField';
import { SalesList } from './SalesList';

type Choice = Period | 'all' | 'custom';
const CHOICES: Choice[] = ['today', 'yesterday', 'week', 'month', 'last30', 'all', 'custom'];

const selectClass = 'block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Tenant admin: every sale, with revenue, cost and profit for the chosen
 * filters. Links can preset filters: ?from=&to=&salesPersonId=&productId=&paymentMethod=
 * (the dashboard uses this).
 */
export function SalesPage() {
  const { user } = useAuth();
  const zone = user?.tenantTimezone;
  const currency = user?.currencyCode;
  const today = todayIn(zone);
  const [params] = useSearchParams();
  const linkedFrom = params.get('from') ?? '';
  const linkedTo = params.get('to') ?? '';
  const linkedRange = DATE.test(linkedFrom) && DATE.test(linkedTo);
  const linkedPayment = params.get('paymentMethod') ?? '';

  const [choice, setChoice] = useState<Choice>(linkedRange ? 'custom' : 'today');
  const [customFrom, setCustomFrom] = useState(linkedRange ? linkedFrom : today);
  const [customTo, setCustomTo] = useState(linkedRange ? linkedTo : today);
  const [salesPersonId, setSalesPersonId] = useState(params.get('salesPersonId') ?? '');
  const [productId, setProductId] = useState(params.get('productId') ?? '');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | ''>(
    (PAYMENT_METHODS as string[]).includes(linkedPayment) ? (linkedPayment as PaymentMethod) : '',
  );
  const [status, setStatus] = useState<SaleStatus | ''>('');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search);
  const [page, setPage] = useState(0);

  const range =
    choice === 'all' ? {} : choice === 'custom' ? { from: customFrom, to: customTo } : periodRange(choice, zone);
  const rangeInvalid = choice === 'custom' && (!customFrom || !customTo || customTo < customFrom);
  const filters: SaleFilters = { ...range, salesPersonId, productId, paymentMethod, status, search: debouncedSearch };

  const staff = useQuery({ queryKey: staffKeys.list('', 'all'), queryFn: () => fetchSalesPersons('', 'all') });
  const totals = useQuery({
    queryKey: saleKeys.totals(filters),
    queryFn: () => fetchSalesTotals(filters),
    placeholderData: keepPreviousData,
    enabled: !rangeInvalid,
  });
  const sales = useQuery({
    queryKey: saleKeys.list(filters, page),
    queryFn: () => fetchSales(filters, page),
    placeholderData: keepPreviousData,
    enabled: !rangeInvalid,
  });

  const resetPage = <T,>(set: (value: T) => void) => (value: T) => {
    set(value);
    setPage(0);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sales"
        description="Every sale in your business. Voided sales stay listed but are not counted."
        actions={
          <Link to="/sell" className={buttonClassName()}>
            New sale
          </Link>
        }
      />

      <Card>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Select label="Period" value={choice} onChange={resetPage((v: string) => setChoice(v as Choice))}>
            {CHOICES.map((c) => (
              <option key={c} value={c}>
                {c === 'all' ? 'All time' : c === 'custom' ? 'Choose dates…' : PERIOD_LABELS[c]}
              </option>
            ))}
          </Select>
          <Select label="Sold by" value={salesPersonId} onChange={resetPage(setSalesPersonId)}>
            <option value="">Everyone</option>
            {user && <option value={user.id}>{user.fullName} (you)</option>}
            {staff.data?.content.map((p) => (
              <option key={p.id} value={p.id}>
                {p.fullName}
                {p.active ? '' : ' (inactive)'}
              </option>
            ))}
          </Select>
          <Select label="Payment" value={paymentMethod} onChange={resetPage((v: string) => setPaymentMethod(v as PaymentMethod | ''))}>
            <option value="">Any</option>
            {PAYMENT_METHODS.map((m) => (
              <option key={m} value={m}>
                {PAYMENT_LABELS[m]}
              </option>
            ))}
          </Select>
          <Select label="Status" value={status} onChange={resetPage((v: string) => setStatus(v as SaleStatus | ''))}>
            <option value="">Any</option>
            <option value="COMPLETED">Completed</option>
            <option value="VOIDED">Voided</option>
          </Select>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {choice === 'custom' && (
            <>
              <TextField label="From" type="date" value={customFrom} max={today} onChange={(e) => resetPage(setCustomFrom)(e.target.value)} />
              <TextField
                label="To"
                type="date"
                value={customTo}
                max={today}
                onChange={(e) => resetPage(setCustomTo)(e.target.value)}
                error={rangeInvalid ? 'Choose an end date on or after the start date' : undefined}
              />
            </>
          )}
          <ProductFilterField value={productId} onChange={resetPage(setProductId)} />
          <TextField
            label="Sale number"
            type="search"
            inputMode="numeric"
            placeholder="e.g. 245"
            value={search}
            onChange={(e) => resetPage(setSearch)(e.target.value)}
          />
        </div>
      </Card>

      {!rangeInvalid && (
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Revenue" value={totals.data ? formatMoney(totals.data.totalAmount, currency) : '—'} />
          <Stat label="Cost" value={totals.data ? formatMoney(totals.data.totalCost, currency) : '—'} />
          <Stat label="Profit" value={totals.data ? formatMoney(totals.data.totalProfit, currency) : '—'} />
          <Stat
            label="Sales"
            value={totals.data ? formatNumber(totals.data.saleCount) : '—'}
            note={totals.data && totals.data.voidedCount > 0 ? `${formatNumber(totals.data.voidedCount)} voided` : undefined}
          />
        </dl>
      )}

      <Card>
        {rangeInvalid && <EmptyState title="Choose a valid date range" />}
        {!rangeInvalid && sales.isPending && <LoadingState />}
        {sales.isError && <ErrorState error={sales.error} onRetry={() => void sales.refetch()} />}
        {sales.isSuccess && !rangeInvalid && sales.data.content.length === 0 && <EmptyState title="No sales match these filters" />}
        {sales.isSuccess && !rangeInvalid && sales.data.content.length > 0 && (
          <>
            <SalesList sales={sales.data.content} linkPrefix="/sales" showSeller />
            <Pagination
              page={sales.data.page}
              totalPages={sales.data.totalPages}
              totalElements={sales.data.totalElements}
              onPageChange={setPage}
            />
          </>
        )}
      </Card>
    </div>
  );
}

function Select({ label, value, onChange, children }: { label: string; value: string; onChange: (value: string) => void; children: ReactNode }) {
  const id = `filter-${label.toLowerCase().replace(/\W+/g, '-')}`;
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-slate-700">
        {label}
      </label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={selectClass}>
        {children}
      </select>
    </div>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <dt className="text-sm text-slate-500">{label}</dt>
      <dd className="mt-1 text-xl font-semibold tabular-nums text-slate-900">{value}</dd>
      {note && <dd className="text-xs text-slate-500">{note}</dd>}
    </div>
  );
}
