import { useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { AlertTriangle, Banknote, ChevronDown, FileText, HandCoins, Package, Plus, Search, Truck } from 'lucide-react';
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
import { TextField } from '../../components/ui/TextField';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { cn } from '../../lib/cn';
import { formatDay, todayIn } from '../../lib/dates';
import { formatDate, formatMoney, formatNumber } from '../../lib/format';
import { useAuth } from '../auth/AuthContext';
import { DEBT_FILTERS, payPurchase, type DebtFilter, type PaymentInput } from '../credit/api';
import { RecordPaymentDialog } from '../credit/RecordPaymentDialog';
import { purchaseKeys, type PurchaseListItem } from '../purchases/api';
import { PurchasePaymentBadge } from '../purchases/PurchaseStatusBadge';
import {
  fetchPayables,
  fetchPayableSummary,
  fetchSupplierBalances,
  payableKeys,
  type PayableFilters,
  type SupplierBalance,
} from './api';

type View = 'suppliers' | 'invoices';

/**
 * What the business owes its suppliers: purchases on credit that are not
 * fully paid (and, on request, paid ones). By supplier or by invoice, with
 * "Record payment" on each invoice. Tenant admin only.
 */
export function PayablesPage() {
  const { user } = useAuth();
  const zone = user?.tenantTimezone;
  const today = todayIn(zone);
  const [view, setView] = useState<View>('suppliers');
  const [status, setStatus] = useState<DebtFilter>('outstanding');
  const [period, setPeriod] = useState<RangeValue>({ choice: 'all', range: null });
  const [search, setSearch] = useState('');
  const q = useDebouncedValue(search);
  const [page, setPage] = useState(0);
  const [paying, setPaying] = useState<PurchaseListItem | null>(null);

  const filters: PayableFilters = { status, from: period.range?.from, to: period.range?.to, q };
  const summary = useQuery({
    queryKey: payableKeys.summary(period.range?.from, period.range?.to),
    queryFn: () => fetchPayableSummary(period.range?.from, period.range?.to),
    placeholderData: keepPreviousData,
  });
  const reset = <T,>(set: (value: T) => void) => (value: T) => {
    set(value);
    setPage(0);
  };
  const s = summary.data;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payables"
        description="Purchases on credit: what you still owe your suppliers, and when it is due."
        actions={
          <Button asChild>
            <Link to="/purchases/new">
              <Plus aria-hidden />
              New purchase
            </Link>
          </Button>
        }
      />

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Total payable"
          icon={Truck}
          value={s ? <MoneyText value={s.totalPayable} /> : '—'}
          note={s ? `${formatNumber(s.openInvoiceCount)} unpaid ${s.openInvoiceCount === 1 ? 'invoice' : 'invoices'}` : undefined}
        />
        <StatCard label="Suppliers owed" icon={Package} value={s ? formatNumber(s.supplierCount) : '—'} />
        <StatCard
          label="Overdue"
          icon={AlertTriangle}
          tone={s && Number(s.overdueAmount) > 0 ? 'danger' : 'default'}
          value={s ? <MoneyText value={s.overdueAmount} /> : '—'}
          note="Past the due date"
        />
        <StatCard
          label={period.choice === 'all' ? 'Paid this month' : 'Paid in period'}
          icon={Banknote}
          tone="success"
          value={s ? <MoneyText value={s.paid} /> : '—'}
          note={s ? `${formatDate(s.from)} – ${formatDate(s.to)}` : undefined}
        />
      </dl>

      <Card>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <Tabs value={view} onValueChange={(v) => reset(setView)(v as View)}>
              <TabsList label="View">
                <TabsTrigger value="suppliers">
                  <Truck aria-hidden />
                  By supplier
                </TabsTrigger>
                <TabsTrigger value="invoices">
                  <FileText aria-hidden />
                  By invoice
                </TabsTrigger>
              </TabsList>
            </Tabs>
            <SegmentedControl<DebtFilter> label="Status" options={DEBT_FILTERS} value={status} onChange={reset(setStatus)} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="Search"
              type="search"
              placeholder={view === 'suppliers' ? 'Supplier name' : 'Supplier or invoice number'}
              leading={<Search aria-hidden />}
              value={search}
              onChange={(e) => reset(setSearch)(e.target.value)}
            />
            <div>
              <p className="mb-1.5 text-sm font-medium">Invoice date</p>
              <DateRangePicker
                value={period}
                onChange={reset(setPeriod)}
                options={['week', 'month', 'last30']}
                allowAll
                today={today}
                timeZone={zone}
                label="Invoice date"
                className="w-full"
              />
            </div>
          </div>
        </div>
      </Card>

      {view === 'invoices' ? (
        <InvoicesView filters={filters} page={page} onPage={setPage} onPay={setPaying} />
      ) : (
        <SuppliersView filters={filters} page={page} onPage={setPage} onPay={setPaying} />
      )}

      <PayInvoiceDialog invoice={paying} onClose={() => setPaying(null)} />
    </div>
  );
}

function invoiceColumns(): Column<PurchaseListItem>[] {
  return [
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
    { key: 'supplier', header: 'Supplier', cell: (p) => <span className="font-medium">{p.supplierName}</span> },
    { key: 'total', header: 'Total', align: 'right', cell: (p) => <MoneyText value={p.totalCost} /> },
    { key: 'paid', header: 'Paid', align: 'right', cell: (p) => <MoneyText value={p.amountPaid} tone="muted" /> },
    {
      key: 'balance',
      header: 'Balance',
      align: 'right',
      cell: (p) => <MoneyText value={p.balance} tone={Number(p.balance) > 0 ? 'danger' : 'success'} className="font-semibold" />,
    },
    {
      key: 'due',
      header: 'Due',
      cell: (p) => (p.dueDate ? <span className={cn(p.overdue && 'font-medium text-danger')}>{formatDate(p.dueDate)}</span> : '—'),
    },
    { key: 'status', header: 'Status', cell: (p) => <PurchasePaymentBadge purchase={p} /> },
  ];
}

function InvoicesView({
  filters,
  page,
  onPage,
  onPay,
}: {
  filters: PayableFilters;
  page: number;
  onPage: (page: number) => void;
  onPay: (invoice: PurchaseListItem) => void;
}) {
  const invoices = useQuery({
    queryKey: payableKeys.invoices(filters, page),
    queryFn: () => fetchPayables(filters, page),
    placeholderData: keepPreviousData,
  });
  return (
    <DataTable
      label="Invoices on credit"
      columns={invoiceColumns()}
      rows={invoices.data?.content}
      rowKey={(p) => p.id}
      rowHref={(p) => `/purchases/${p.id}`}
      rowActions={(p) => (
        <RowActions label={`Actions for invoice ${p.invoiceNumber}`}>
          {p.status === 'RECORDED' && Number(p.balance) > 0 && (
            <DropdownMenuItem onSelect={() => onPay(p)}>
              <HandCoins aria-hidden />
              Record payment
            </DropdownMenuItem>
          )}
          <DropdownMenuLink to={`/purchases/${p.id}`}>
            <FileText aria-hidden />
            Open invoice
          </DropdownMenuLink>
        </RowActions>
      )}
      loading={invoices.isFetching}
      error={invoices.isError ? invoices.error : undefined}
      onRetry={() => void invoices.refetch()}
      empty={<EmptyState icon={Truck} title={emptyTitle(filters.status)} />}
      page={
        invoices.data && {
          number: invoices.data.page,
          totalPages: invoices.data.totalPages,
          totalElements: invoices.data.totalElements,
          onChange: onPage,
        }
      }
      mobileCard={(p) => (
        <div>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate font-medium">{p.supplierName}</p>
              <p className="text-xs text-muted-foreground">
                {p.invoiceNumber} · {formatDay(p.purchaseDate)}
              </p>
            </div>
            <PurchasePaymentBadge purchase={p} />
          </div>
          <div className="mt-2 flex items-end justify-between gap-3 text-sm">
            <span className="text-muted-foreground">{p.dueDate ? `Due ${formatDate(p.dueDate)}` : 'No due date'}</span>
            <span className="text-right">
              <MoneyText value={p.balance} tone={Number(p.balance) > 0 ? 'danger' : 'success'} className="text-base font-semibold" />
              <span className="block text-xs text-muted-foreground">
                of <MoneyText value={p.totalCost} />
              </span>
            </span>
          </div>
        </div>
      )}
    />
  );
}

function SuppliersView({
  filters,
  page,
  onPage,
  onPay,
}: {
  filters: PayableFilters;
  page: number;
  onPage: (page: number) => void;
  onPay: (invoice: PurchaseListItem) => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const suppliers = useQuery({
    queryKey: payableKeys.suppliers(filters, page),
    queryFn: () => fetchSupplierBalances(filters, page),
    placeholderData: keepPreviousData,
  });
  if (suppliers.isError) {
    return <ErrorState error={suppliers.error} onRetry={() => void suppliers.refetch()} compact />;
  }
  if (suppliers.isPending) {
    return (
      <div className="rounded-xl border border-border bg-card shadow-card">
        <SkeletonRows label="Loading suppliers" />
      </div>
    );
  }
  if (suppliers.data.content.length === 0) {
    return <EmptyState icon={Truck} title={emptyTitle(filters.status)} />;
  }
  return (
    <div className={cn(suppliers.isFetching && 'opacity-60 transition-opacity')}>
      <ul aria-label="Suppliers" className="space-y-2">
        {suppliers.data.content.map((s) => (
          <SupplierItem
            key={s.supplierId}
            supplier={s}
            expanded={open === s.supplierId}
            onToggle={() => setOpen((current) => (current === s.supplierId ? null : s.supplierId))}
            filters={filters}
            onPay={onPay}
          />
        ))}
      </ul>
      <Pagination
        page={suppliers.data.page}
        totalPages={suppliers.data.totalPages}
        totalElements={suppliers.data.totalElements}
        onPageChange={onPage}
      />
    </div>
  );
}

function SupplierItem({
  supplier,
  expanded,
  onToggle,
  filters,
  onPay,
}: {
  supplier: SupplierBalance;
  expanded: boolean;
  onToggle: () => void;
  filters: PayableFilters;
  onPay: (invoice: PurchaseListItem) => void;
}) {
  const panelId = `supplier-${supplier.supplierId}`;
  const overdue = Number(supplier.overdueAmount) > 0;
  return (
    <li className="rounded-xl border border-border bg-card shadow-card">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        aria-controls={panelId}
        className="flex w-full items-center gap-3 rounded-xl p-4 text-left hover:bg-accent/40"
      >
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary-soft-foreground">
          <Truck className="size-4" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="truncate font-medium">{supplier.name}</span>
            {overdue && <StatusBadge status="OVERDUE" />}
          </span>
          <span className="block text-xs text-muted-foreground">
            {supplier.phone ? `${supplier.phone} · ` : ''}
            {formatNumber(supplier.openInvoiceCount)} unpaid of {formatNumber(supplier.invoiceCount)}{' '}
            {supplier.invoiceCount === 1 ? 'invoice' : 'invoices'}
            {supplier.nextDueDate && ` · next due ${formatDate(supplier.nextDueDate)}`}
          </span>
        </span>
        <span className="hidden text-right text-sm sm:block">
          <span className="block text-xs text-muted-foreground">Paid</span>
          <MoneyText value={supplier.amountPaid} tone="muted" />
        </span>
        <span className="text-right">
          <span className="block text-xs text-muted-foreground">You owe</span>
          <MoneyText value={supplier.balance} tone={Number(supplier.balance) > 0 ? 'danger' : 'success'} className="font-semibold" />
          {overdue && (
            <span className="block text-xs text-danger">
              <MoneyText value={supplier.overdueAmount} /> overdue
            </span>
          )}
        </span>
        <ChevronDown className={cn('size-4 shrink-0 text-muted-foreground transition-transform', expanded && 'rotate-180')} aria-hidden />
      </button>
      {expanded && (
        <div id={panelId} className="border-t border-border px-2 pb-2">
          <SupplierInvoices supplierId={supplier.supplierId} filters={filters} onPay={onPay} />
        </div>
      )}
    </li>
  );
}

function SupplierInvoices({
  supplierId,
  filters,
  onPay,
}: {
  supplierId: string;
  filters: PayableFilters;
  onPay: (invoice: PurchaseListItem) => void;
}) {
  const scoped = { ...filters, q: undefined, supplierId };
  const invoices = useQuery({ queryKey: payableKeys.invoices(scoped, 0), queryFn: () => fetchPayables(scoped, 0, 100) });
  if (invoices.isPending) {
    return <SkeletonRows rows={2} />;
  }
  if (invoices.isError) {
    return <ErrorState error={invoices.error} onRetry={() => void invoices.refetch()} compact />;
  }
  return (
    <ul className="divide-y divide-border" aria-label="Invoices of this supplier">
      {invoices.data.content.map((p) => (
        <li key={p.id} className="flex flex-wrap items-center gap-3 px-2 py-3 text-sm">
          <Link to={`/purchases/${p.id}`} className="min-w-0 flex-1 rounded hover:text-primary">
            <span className="font-medium">{p.invoiceNumber}</span>
            <span className="text-muted-foreground"> · {formatDay(p.purchaseDate)}</span>
          </Link>
          <span className="text-xs text-muted-foreground">{p.dueDate ? `Due ${formatDate(p.dueDate)}` : 'No due date'}</span>
          <StatusBadge status={debtStatus(p.paymentStatus, p.overdue)} />
          <MoneyText value={p.balance} tone={Number(p.balance) > 0 ? 'danger' : 'success'} className="w-24 text-right font-semibold" />
          {p.status === 'RECORDED' && Number(p.balance) > 0 ? (
            <Button size="sm" variant="secondary" onClick={() => onPay(p)}>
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

function PayInvoiceDialog({ invoice, onClose }: { invoice: PurchaseListItem | null; onClose: () => void }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const pay = useMutation({
    mutationFn: ({ id, input }: { id: string; input: PaymentInput }) => payPurchase(id, input),
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: payableKeys.all });
      void queryClient.invalidateQueries({ queryKey: purchaseKeys.all });
      toast.success(
        updated.paymentStatus === 'PAID'
          ? `Invoice ${updated.invoiceNumber} is now fully paid`
          : `Payment recorded. Still owed on ${updated.invoiceNumber}: ${formatMoney(updated.balance, user?.currencyCode)}`,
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
      open={invoice !== null}
      onClose={close}
      title="Record payment to supplier"
      subject={invoice ? `Invoice ${invoice.invoiceNumber} · ${invoice.supplierName ?? ''}` : ''}
      balance={Number(invoice?.balance ?? 0)}
      earliestDate={invoice?.purchaseDate ?? todayIn(user?.tenantTimezone)}
      today={todayIn(user?.tenantTimezone)}
      onSubmit={(input) => invoice && pay.mutate({ id: invoice.id, input })}
      pending={pay.isPending}
      error={pay.error}
    />
  );
}

function emptyTitle(status: DebtFilter): string {
  switch (status) {
    case 'outstanding':
      return 'You owe your suppliers nothing right now';
    case 'overdue':
      return 'Nothing is overdue';
    case 'partially_paid':
      return 'No part-paid invoices';
    case 'paid':
      return 'No paid invoices on credit match';
    default:
      return 'No purchases on credit match these filters';
  }
}
