import { useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { AlertTriangle, Banknote, ChevronDown, HandCoins, ReceiptText, Search, Users } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { DataTable, type Column } from '../../components/ui/DataTable';
import { DateRangePicker, type RangeValue } from '../../components/ui/DateRangePicker';
import { DropdownMenuItem, DropdownMenuLink, RowActions } from '../../components/ui/DropdownMenu';
import { MoneyText } from '../../components/ui/MoneyText';
import { Pagination } from '../../components/ui/Pagination';
import { SkeletonRows } from '../../components/ui/Skeleton';
import { StatCard } from '../../components/ui/StatCard';
import { debtStatus, StatusBadge } from '../../components/ui/StatusBadge';
import { EmptyState, ErrorState, PageHeader } from '../../components/ui/States';
import { SegmentedControl, Tabs, TabsList, TabsTrigger } from '../../components/ui/Tabs';
import { SelectField, TextField } from '../../components/ui/TextField';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { cn } from '../../lib/cn';
import { todayIn } from '../../lib/dates';
import { formatDate, formatDateTime, formatMoney, formatNumber } from '../../lib/format';
import { useAuth } from '../auth/AuthContext';
import { DEBT_FILTERS, paySale, type DebtFilter, type PaymentInput } from '../credit/api';
import { RecordPaymentDialog } from '../credit/RecordPaymentDialog';
import { saleKeys } from '../sales/api';
import { fetchSalesPersons, staffKeys } from '../staff/api';
import {
  debtorKeys,
  fetchDebtors,
  fetchDebts,
  fetchDebtorSummary,
  type DebtorFilters,
  type DebtorRow,
  type DebtRow,
} from './api';

type View = 'customers' | 'sales';

/**
 * Credit sales still owed. The tenant admin sees every credit sale and can
 * narrow to one sales person; a sales person only their own (the API
 * enforces it). Two views: by customer (expandable) and by sale. Never any
 * cost or profit.
 */
export function DebtorsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'TENANT_ADMIN';
  const zone = user?.tenantTimezone;
  const today = todayIn(zone);

  const [view, setView] = useState<View>('customers');
  const [status, setStatus] = useState<DebtFilter>('outstanding');
  const [period, setPeriod] = useState<RangeValue>({ choice: 'all', range: null });
  const [search, setSearch] = useState('');
  const q = useDebouncedValue(search);
  const [salesPersonId, setSalesPersonId] = useState('');
  const [page, setPage] = useState(0);
  const [paying, setPaying] = useState<DebtRow | null>(null);

  const filters: DebtorFilters = {
    status,
    from: period.range?.from,
    to: period.range?.to,
    q,
    salesPersonId: isAdmin ? salesPersonId : undefined,
  };

  const summary = useQuery({
    queryKey: debtorKeys.summary(period.range?.from, period.range?.to, filters.salesPersonId),
    queryFn: () => fetchDebtorSummary(period.range?.from, period.range?.to, filters.salesPersonId),
    placeholderData: keepPreviousData,
  });
  const staff = useQuery({
    queryKey: staffKeys.list('', 'all'),
    queryFn: () => fetchSalesPersons('', 'all'),
    enabled: isAdmin,
  });

  const reset = <T,>(set: (value: T) => void) => (value: T) => {
    set(value);
    setPage(0);
  };

  const s = summary.data;
  const collectedLabel =
    period.choice === 'all' ? 'Collected this month' : period.choice === 'custom' ? 'Collected in these dates' : 'Collected in period';

  return (
    <div className="space-y-6">
      <PageHeader
        title="Debtors"
        description={
          isAdmin
            ? 'Credit sales still owed by customers. Record a payment when a customer pays.'
            : 'Your credit sales that customers still owe. Record a payment when a customer pays.'
        }
      />

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Total outstanding"
          icon={HandCoins}
          value={s ? <MoneyText value={s.totalOutstanding} /> : '—'}
          note={s ? `${formatNumber(s.openSaleCount)} unpaid ${s.openSaleCount === 1 ? 'sale' : 'sales'}` : undefined}
        />
        <StatCard
          label="Debtors"
          icon={Users}
          value={s ? formatNumber(s.debtorCount) : '—'}
          note="Customers who still owe"
        />
        <StatCard
          label="Overdue"
          icon={AlertTriangle}
          tone={s && Number(s.overdueAmount) > 0 ? 'danger' : 'default'}
          value={s ? <MoneyText value={s.overdueAmount} /> : '—'}
          note="Past the due date"
        />
        <StatCard
          label={collectedLabel}
          icon={Banknote}
          tone="success"
          value={s ? <MoneyText value={s.collected} /> : '—'}
          note={s ? `${formatDate(s.from)} – ${formatDate(s.to)}` : undefined}
        />
      </dl>

      <Card>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <Tabs value={view} onValueChange={(v) => reset(setView)(v as View)}>
              <TabsList label="View">
                <TabsTrigger value="customers">
                  <Users aria-hidden />
                  By customer
                </TabsTrigger>
                <TabsTrigger value="sales">
                  <ReceiptText aria-hidden />
                  By sale
                </TabsTrigger>
              </TabsList>
            </Tabs>
            <SegmentedControl<DebtFilter> label="Status" options={DEBT_FILTERS} value={status} onChange={reset(setStatus)} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <TextField
              label="Search"
              type="search"
              placeholder="Customer, phone or receipt #"
              leading={<Search aria-hidden />}
              value={search}
              onChange={(e) => reset(setSearch)(e.target.value)}
            />
            <div>
              <p className="mb-1.5 text-sm font-medium">Sale date</p>
              <DateRangePicker
                value={period}
                onChange={reset(setPeriod)}
                options={['today', 'week', 'month', 'last30']}
                allowAll
                today={today}
                timeZone={zone}
                label="Sale date"
                className="w-full"
              />
            </div>
            {isAdmin && (
              <SelectField label="Sales person" value={salesPersonId} onChange={(e) => reset(setSalesPersonId)(e.target.value)}>
                <option value="">Everyone</option>
                {user && <option value={user.id}>{user.fullName} (you)</option>}
                {staff.data?.content.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.fullName}
                    {p.active ? '' : ' (inactive)'}
                  </option>
                ))}
              </SelectField>
            )}
          </div>
        </div>
      </Card>

      {view === 'sales' ? (
        <SalesView filters={filters} page={page} onPage={setPage} onPay={setPaying} isAdmin={isAdmin} />
      ) : (
        <CustomersView filters={filters} page={page} onPage={setPage} onPay={setPaying} isAdmin={isAdmin} />
      )}

      <PayDebtDialog debt={paying} onClose={() => setPaying(null)} />
    </div>
  );
}

// ------------------------------------------------------------------ by sale

function SalesView({
  filters,
  page,
  onPage,
  onPay,
  isAdmin,
}: {
  filters: DebtorFilters;
  page: number;
  onPage: (page: number) => void;
  onPay: (debt: DebtRow) => void;
  isAdmin: boolean;
}) {
  const { user } = useAuth();
  const zone = user?.tenantTimezone;
  const debts = useQuery({
    queryKey: debtorKeys.sales(filters, page),
    queryFn: () => fetchDebts(filters, page),
    placeholderData: keepPreviousData,
  });

  const columns: Column<DebtRow>[] = [
    {
      key: 'date',
      header: 'Date',
      cell: (d) => (
        <span>
          <span className="block">{formatDate(d.soldAt)}</span>
          <span className="block text-xs font-normal text-muted-foreground">Receipt #{d.saleNumber}</span>
        </span>
      ),
    },
    {
      key: 'customer',
      header: 'Customer',
      cell: (d) => (
        <span>
          <span className="block font-medium">{d.customerName}</span>
          <span className="block text-xs tabular-nums text-muted-foreground">{d.customerPhone}</span>
        </span>
      ),
    },
    {
      key: 'items',
      header: 'Items',
      className: 'max-w-56',
      cell: (d) => (
        <span className="line-clamp-2 text-muted-foreground" title={d.items}>
          {d.items ?? `${d.lineCount} items`}
        </span>
      ),
    },
    { key: 'total', header: 'Total', align: 'right', cell: (d) => <MoneyText value={d.totalAmount} /> },
    { key: 'paid', header: 'Paid', align: 'right', cell: (d) => <MoneyText value={d.amountPaid} tone="muted" /> },
    {
      key: 'balance',
      header: 'Balance',
      align: 'right',
      cell: (d) => <MoneyText value={d.balance} tone={Number(d.balance) > 0 ? 'danger' : 'success'} className="font-semibold" />,
    },
    {
      key: 'due',
      header: 'Due',
      cell: (d) => (d.dueDate ? <span className={cn(d.overdue && 'font-medium text-danger')}>{formatDate(d.dueDate)}</span> : '—'),
    },
    { key: 'status', header: 'Status', cell: (d) => <StatusBadge status={debtStatus(d.paymentStatus, d.overdue)} /> },
    ...(isAdmin ? [{ key: 'seller', header: 'Sales person', cell: (d: DebtRow) => d.salesPersonName }] : []),
  ];

  return (
    <DataTable
      label="Credit sales"
      columns={columns}
      rows={debts.data?.content}
      rowKey={(d) => d.saleId}
      rowHref={(d) => `/debtors/sales/${d.saleId}`}
      rowActions={(d) => (
        <RowActions label={`Actions for receipt #${d.saleNumber}`}>
          {Number(d.balance) > 0 && (
            <DropdownMenuItem onSelect={() => onPay(d)}>
              <HandCoins aria-hidden />
              Record payment
            </DropdownMenuItem>
          )}
          <DropdownMenuLink to={`/debtors/sales/${d.saleId}`}>
            <ReceiptText aria-hidden />
            Open sale
          </DropdownMenuLink>
        </RowActions>
      )}
      loading={debts.isFetching}
      error={debts.isError ? debts.error : undefined}
      onRetry={() => void debts.refetch()}
      empty={<EmptyState icon={HandCoins} title={emptyTitle(filters.status)} />}
      page={
        debts.data && {
          number: debts.data.page,
          totalPages: debts.data.totalPages,
          totalElements: debts.data.totalElements,
          onChange: onPage,
        }
      }
      mobileCard={(d) => (
        <div>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate font-medium">{d.customerName}</p>
              <p className="text-xs text-muted-foreground">
                Receipt #{d.saleNumber} · {formatDateTime(d.soldAt, zone)}
              </p>
            </div>
            <StatusBadge status={debtStatus(d.paymentStatus, d.overdue)} />
          </div>
          <div className="mt-2 flex items-end justify-between gap-3 text-sm">
            <span className="text-muted-foreground">
              {d.dueDate ? `Due ${formatDate(d.dueDate)}` : 'No due date'}
              {isAdmin && ` · ${d.salesPersonName}`}
            </span>
            <span className="text-right">
              <MoneyText value={d.balance} tone={Number(d.balance) > 0 ? 'danger' : 'success'} className="text-base font-semibold" />
              <span className="block text-xs text-muted-foreground">
                of <MoneyText value={d.totalAmount} />
              </span>
            </span>
          </div>
        </div>
      )}
    />
  );
}

// ------------------------------------------------------------------ by customer

function CustomersView({
  filters,
  page,
  onPage,
  onPay,
  isAdmin,
}: {
  filters: DebtorFilters;
  page: number;
  onPage: (page: number) => void;
  onPay: (debt: DebtRow) => void;
  isAdmin: boolean;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const debtors = useQuery({
    queryKey: debtorKeys.customers(filters, page),
    queryFn: () => fetchDebtors(filters, page),
    placeholderData: keepPreviousData,
  });

  if (debtors.isError) {
    return <ErrorState error={debtors.error} onRetry={() => void debtors.refetch()} compact />;
  }
  if (debtors.isPending) {
    return (
      <div className="rounded-xl border border-border bg-card shadow-card">
        <SkeletonRows label="Loading debtors" />
      </div>
    );
  }
  if (debtors.data.content.length === 0) {
    return <EmptyState icon={Users} title={emptyTitle(filters.status)} />;
  }

  return (
    <div className={cn(debtors.isFetching && 'opacity-60 transition-opacity')}>
      <ul aria-label="Debtors" className="space-y-2">
        {debtors.data.content.map((c) => (
          <DebtorItem
            key={c.customerId}
            debtor={c}
            expanded={open === c.customerId}
            onToggle={() => setOpen((current) => (current === c.customerId ? null : c.customerId))}
            filters={filters}
            onPay={onPay}
            isAdmin={isAdmin}
          />
        ))}
      </ul>
      <Pagination
        page={debtors.data.page}
        totalPages={debtors.data.totalPages}
        totalElements={debtors.data.totalElements}
        onPageChange={onPage}
      />
    </div>
  );
}

function DebtorItem({
  debtor,
  expanded,
  onToggle,
  filters,
  onPay,
  isAdmin,
}: {
  debtor: DebtorRow;
  expanded: boolean;
  onToggle: () => void;
  filters: DebtorFilters;
  onPay: (debt: DebtRow) => void;
  isAdmin: boolean;
}) {
  const panelId = `debtor-${debtor.customerId}`;
  const overdue = Number(debtor.overdueAmount) > 0;
  return (
    <li className="rounded-xl border border-border bg-card shadow-card">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        aria-controls={panelId}
        className="flex w-full items-center gap-3 rounded-xl p-4 text-left hover:bg-accent/40"
      >
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-sm font-semibold text-primary-soft-foreground">
          {debtor.name
            .split(/\s+/)
            .slice(0, 2)
            .map((w) => w[0]?.toUpperCase())
            .join('')}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="truncate font-medium">{debtor.name}</span>
            {overdue && <StatusBadge status="OVERDUE" />}
          </span>
          <span className="block text-xs tabular-nums text-muted-foreground">
            {debtor.phone} · {formatNumber(debtor.openSaleCount)} unpaid of {formatNumber(debtor.saleCount)}{' '}
            {debtor.saleCount === 1 ? 'sale' : 'sales'}
            {debtor.nextDueDate && ` · next due ${formatDate(debtor.nextDueDate)}`}
          </span>
        </span>
        <span className="hidden text-right text-sm sm:block">
          <span className="block text-xs text-muted-foreground">Paid</span>
          <MoneyText value={debtor.amountPaid} tone="muted" />
        </span>
        <span className="text-right">
          <span className="block text-xs text-muted-foreground">Owes</span>
          <MoneyText value={debtor.balance} tone={Number(debtor.balance) > 0 ? 'danger' : 'success'} className="font-semibold" />
          {overdue && (
            <span className="block text-xs text-danger">
              <MoneyText value={debtor.overdueAmount} /> overdue
            </span>
          )}
        </span>
        <ChevronDown className={cn('size-4 shrink-0 text-muted-foreground transition-transform', expanded && 'rotate-180')} aria-hidden />
      </button>
      {expanded && (
        <div id={panelId} className="border-t border-border px-2 pb-2">
          <CustomerSales customerId={debtor.customerId} filters={filters} onPay={onPay} isAdmin={isAdmin} />
        </div>
      )}
    </li>
  );
}

function CustomerSales({
  customerId,
  filters,
  onPay,
  isAdmin,
}: {
  customerId: string;
  filters: DebtorFilters;
  onPay: (debt: DebtRow) => void;
  isAdmin: boolean;
}) {
  const scoped = { ...filters, customerId };
  const sales = useQuery({ queryKey: debtorKeys.sales(scoped, 0), queryFn: () => fetchDebts(scoped, 0, 100) });
  if (sales.isPending) {
    return <SkeletonRows rows={2} />;
  }
  if (sales.isError) {
    return <ErrorState error={sales.error} onRetry={() => void sales.refetch()} compact />;
  }
  return (
    <ul className="divide-y divide-border" aria-label="Credit sales of this customer">
      {sales.data.content.map((d) => (
        <li key={d.saleId} className="flex flex-wrap items-center gap-3 px-2 py-3 text-sm">
          <Link to={`/debtors/sales/${d.saleId}`} className="min-w-0 flex-1 rounded hover:text-primary">
            <span className="font-medium">Receipt #{d.saleNumber}</span>
            <span className="text-muted-foreground"> · {formatDate(d.soldAt)}</span>
            {isAdmin && <span className="text-muted-foreground"> · {d.salesPersonName}</span>}
            <span className="block truncate text-xs text-muted-foreground">{d.items}</span>
          </Link>
          <span className="text-xs text-muted-foreground">{d.dueDate ? `Due ${formatDate(d.dueDate)}` : 'No due date'}</span>
          <StatusBadge status={debtStatus(d.paymentStatus, d.overdue)} />
          <MoneyText value={d.balance} tone={Number(d.balance) > 0 ? 'danger' : 'success'} className="w-24 text-right font-semibold" />
          {Number(d.balance) > 0 ? (
            <Button size="sm" variant="secondary" onClick={() => onPay(d)}>
              <HandCoins aria-hidden />
              Record payment
            </Button>
          ) : (
            <span className="w-[8.5rem]" />
          )}
        </li>
      ))}
    </ul>
  );
}

// ------------------------------------------------------------------ paying from the list

function PayDebtDialog({ debt, onClose }: { debt: DebtRow | null; onClose: () => void }) {
  const { user } = useAuth();
  const zone = user?.tenantTimezone;
  const queryClient = useQueryClient();
  const pay = useMutation({
    mutationFn: ({ saleId, input }: { saleId: string; input: PaymentInput }) => paySale(saleId, input),
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: debtorKeys.all });
      void queryClient.invalidateQueries({ queryKey: saleKeys.all });
      toast.success(
        updated.paymentStatus === 'PAID'
          ? `Receipt #${updated.saleNumber} is now fully paid`
          : `Payment recorded. Still owed on receipt #${updated.saleNumber}: ${formatMoney(updated.balance, user?.currencyCode)}`,
      );
      close();
    },
  });

  function close() {
    pay.reset();
    onClose();
  }

  return (
    <RecordPaymentDialog
      open={debt !== null}
      onClose={close}
      title="Record payment"
      subject={debt ? `Receipt #${debt.saleNumber} · ${debt.customerName}` : ''}
      balance={Number(debt?.balance ?? 0)}
      earliestDate={debt ? todayIn(zone, new Date(debt.soldAt)) : todayIn(zone)}
      today={todayIn(zone)}
      onSubmit={(input) => debt && pay.mutate({ saleId: debt.saleId, input })}
      pending={pay.isPending}
      error={pay.error}
    />
  );
}

function emptyTitle(status: DebtFilter): string {
  switch (status) {
    case 'outstanding':
      return 'Nobody owes anything right now';
    case 'overdue':
      return 'Nothing is overdue';
    case 'partially_paid':
      return 'No part-paid credit sales';
    case 'paid':
      return 'No paid credit sales match';
    default:
      return 'No credit sales match these filters';
  }
}
