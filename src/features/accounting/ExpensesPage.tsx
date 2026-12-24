import { useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Ban, Plus, ReceiptText, Tags, Wallet } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { CreatableCombobox } from '../../components/ui/CreatableCombobox';
import { DataTable, type Column } from '../../components/ui/DataTable';
import { DateRangePicker, type RangeValue } from '../../components/ui/DateRangePicker';
import { DropdownMenuItem, RowActions } from '../../components/ui/DropdownMenu';
import { Modal } from '../../components/ui/Modal';
import { MoneyText } from '../../components/ui/MoneyText';
import { StatCard } from '../../components/ui/StatCard';
import { EmptyState, PageHeader } from '../../components/ui/States';
import { SegmentedControl } from '../../components/ui/Tabs';
import { Alert } from '../../components/ui/Alert';
import { SelectField, TextAreaField, TextField } from '../../components/ui/TextField';
import { periodRange, todayIn } from '../../lib/dates';
import { formatDate } from '../../lib/format';
import { useAuth } from '../auth/AuthContext';
import {
  DEFAULT_EXPENSE_CATEGORIES,
  PAYMENT_ACCOUNT_LABELS,
  accountingKeys,
  createExpense,
  fetchExpenseCategories,
  fetchExpenseSummary,
  fetchExpenses,
  voidExpense,
  type Expense,
  type PaymentAccount,
} from './api';
import { AccountSelect, VoidEntryDialog, fieldErrorsOf, generalErrorOf } from './shared';

type Status = 'active' | 'voided' | 'all';
const PAGE_SIZE = 20;

/**
 * Expenses: rent, salaries, transport and the like. Recorded once, never
 * edited; a mistake is voided with a reason.
 */
export function ExpensesPage() {
  const { user } = useAuth();
  const zone = user?.tenantTimezone;
  const today = todayIn(zone);
  const [period, setPeriod] = useState<RangeValue>({ choice: 'month', range: periodRange('month', zone) });
  const [categoryId, setCategoryId] = useState('');
  const [status, setStatus] = useState<Status>('active');
  const [page, setPage] = useState(0);
  const [adding, setAdding] = useState(false);
  const [voiding, setVoiding] = useState<Expense | null>(null);
  const queryClient = useQueryClient();

  const range = { from: period.range?.from, to: period.range?.to, categoryId };
  const params = { ...range, status, page, size: PAGE_SIZE };
  const list = useQuery({ queryKey: accountingKeys.expenses(params), queryFn: () => fetchExpenses(params), placeholderData: keepPreviousData });
  const summary = useQuery({ queryKey: accountingKeys.expenseSummary(range), queryFn: () => fetchExpenseSummary(range) });
  const categories = useQuery({ queryKey: accountingKeys.expenseCategories, queryFn: fetchExpenseCategories });

  const refresh = () => void queryClient.invalidateQueries({ queryKey: accountingKeys.all });

  const columns: Column<Expense>[] = [
    { key: 'date', header: 'Date', cell: (e) => formatDate(e.expenseDate) },
    {
      key: 'category',
      header: 'Category',
      cell: (e) => (
        <span className="flex items-center gap-2">
          {e.categoryName}
          {e.voided && <Badge tone="gray">Voided</Badge>}
        </span>
      ),
    },
    { key: 'note', header: 'Note', cell: (e) => <span className="text-muted-foreground">{e.voided ? e.voidReason : (e.note ?? '—')}</span> },
    { key: 'account', header: 'Paid from', cell: (e) => PAYMENT_ACCOUNT_LABELS[e.paymentAccount] },
    { key: 'amount', header: 'Amount', align: 'right', cell: (e) => <MoneyText value={e.amount} strike={e.voided} className="font-medium" /> },
  ];

  const top = summary.data?.byCategory[0];
  const maxCategory = summary.data?.byCategory.reduce((m, c) => Math.max(m, c.total), 0) ?? 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Expenses"
        description="Rent, salaries, transport and other running costs. They reduce profit on the day they are paid."
        actions={
          <Button onClick={() => setAdding(true)}>
            <Plus aria-hidden /> Record expense
          </Button>
        }
      />

      <dl className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Total expenses" icon={Wallet} value={<MoneyText value={summary.data?.total ?? 0} />} note={period.range ? `${formatDate(period.range.from)} – ${formatDate(period.range.to)}` : 'All time'} />
        <StatCard label="Entries" icon={ReceiptText} value={summary.data?.count ?? 0} note="Voided ones left out" />
        <StatCard label="Largest category" icon={Tags} value={top ? top.categoryName : '—'} note={top ? <MoneyText value={top.total} /> : 'Nothing recorded yet'} />
      </dl>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Card padded={false}>
          <div className="flex flex-wrap items-end gap-3 border-b border-border p-4">
            <DateRangePicker value={period} onChange={(v) => { setPeriod(v); setPage(0); }} today={today} timeZone={zone} allowAll options={['month', 'last30', 'week', 'today']} />
            <SelectField label="Category" className="min-w-44" value={categoryId} onChange={(e) => { setCategoryId(e.target.value); setPage(0); }}>
              <option value="">All categories</option>
              {categories.data?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </SelectField>
            <SegmentedControl
              label="Show"
              value={status}
              onChange={(v) => { setStatus(v); setPage(0); }}
              options={[
                { value: 'active', label: 'Recorded' },
                { value: 'voided', label: 'Voided' },
                { value: 'all', label: 'All' },
              ]}
            />
          </div>
          <DataTable
            label="Expenses"
            columns={columns}
            rows={list.data?.content}
            rowKey={(e) => e.id}
            loading={list.isPending}
            error={list.error}
            onRetry={() => void list.refetch()}
            rowActions={(e) =>
              e.voided ? null : (
                <RowActions label={`Actions for the ${e.categoryName} expense of ${formatDate(e.expenseDate)}`}>
                  <DropdownMenuItem danger onSelect={() => setVoiding(e)}>
                    <Ban aria-hidden /> Void
                  </DropdownMenuItem>
                </RowActions>
              )
            }
            mobileCard={(e) => (
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium">
                    {e.categoryName} {e.voided && <Badge tone="gray">Voided</Badge>}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {formatDate(e.expenseDate)} · {PAYMENT_ACCOUNT_LABELS[e.paymentAccount]}
                    {e.note ? ` · ${e.note}` : ''}
                  </p>
                </div>
                <MoneyText value={e.amount} strike={e.voided} className="font-semibold" />
              </div>
            )}
            empty={
              <EmptyState title="No expenses in this period" icon={Wallet} action={<Button onClick={() => setAdding(true)}>Record expense</Button>}>
                Record rent, salaries, transport and other costs so profit and the balance sheet are complete.
              </EmptyState>
            }
            page={list.data ? { number: list.data.page, totalPages: list.data.totalPages, totalElements: list.data.totalElements, onChange: setPage } : undefined}
          />
        </Card>

        <Card title="By category">
          {summary.data && summary.data.byCategory.length > 0 ? (
            <ul className="space-y-3">
              {summary.data.byCategory.map((c) => (
                <li key={c.categoryName}>
                  <div className="flex justify-between text-sm">
                    <span>{c.categoryName}</span>
                    <MoneyText value={c.total} className="font-medium" />
                  </div>
                  <div className="mt-1 h-2 rounded-full bg-muted">
                    <div className="h-2 rounded-full bg-primary" style={{ width: `${maxCategory ? (c.total / maxCategory) * 100 : 0}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Nothing recorded in this period.</p>
          )}
        </Card>
      </div>

      <RecordExpenseDialog
        open={adding}
        onClose={() => setAdding(false)}
        today={today}
        categories={categories.data?.map((c) => c.name) ?? []}
        onSaved={refresh}
      />
      {voiding && (
        <VoidEntryDialog
          open
          title={`Void this ${voiding.categoryName} expense?`}
          description={<>It stays on record as voided and comes off the books today. This cannot be undone.</>}
          confirmLabel="Void expense"
          onVoid={(reason) => voidExpense(voiding.id, reason)}
          onDone={refresh}
          onClose={() => setVoiding(null)}
        />
      )}
    </div>
  );
}

function RecordExpenseDialog({
  open,
  onClose,
  today,
  categories,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  today: string;
  categories: string[];
  onSaved: () => void;
}) {
  const [date, setDate] = useState(today);
  const [category, setCategory] = useState('');
  const [amount, setAmount] = useState('');
  const [account, setAccount] = useState<PaymentAccount>('CASH');
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const reset = () => {
    setDate(today);
    setCategory('');
    setAmount('');
    setAccount('CASH');
    setNote('');
    setErrors({});
  };
  const save = useMutation({
    mutationFn: () => createExpense({ expenseDate: date, categoryName: category.trim(), amount: amount.trim(), paymentAccount: account, note: note.trim() || undefined }),
    onSuccess: (expense) => {
      toast.success(`${expense.categoryName} expense recorded`);
      onSaved();
      reset();
      onClose();
    },
    onError: (error) => setErrors(fieldErrorsOf(error)),
  });

  const options = Array.from(new Set([...categories, ...DEFAULT_EXPENSE_CATEGORIES]));
  const general = generalErrorOf(save.error, ['expenseDate', 'categoryName', 'amount', 'paymentAccount', 'note']);

  return (
    <Modal open={open} onClose={onClose} busy={save.isPending} title="Record expense" description="Paid out of the business today or on an earlier date.">
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const problems: Record<string, string> = {};
          if (!date) problems.expenseDate = 'Choose the date';
          else if (date > today) problems.expenseDate = "Can't be in the future";
          if (!category.trim()) problems.categoryName = 'Choose or type a category';
          if (!/^\d{1,12}(\.\d{1,2})?$/.test(amount.trim()) || Number(amount) <= 0) problems.amount = 'Enter an amount more than 0, with at most 2 decimals';
          setErrors(problems);
          if (Object.keys(problems).length === 0) save.mutate();
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Date" type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} error={errors.expenseDate} />
          <TextField label="Amount" inputMode="decimal" autoComplete="off" placeholder="0.00" value={amount} onChange={(e) => setAmount(e.target.value)} error={errors.amount} />
        </div>
        <CreatableCombobox label="Category" value={category} onChange={setCategory} options={options} newLabel="New category" error={errors.categoryName} />
        <AccountSelect label="Paid from" value={account} onChange={(e) => setAccount(e.target.value as PaymentAccount)} error={errors.paymentAccount} />
        <TextAreaField id="expense-note" label="Note" labelNote="optional" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} error={errors.note} />
        {general && <Alert>{general}</Alert>}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={save.isPending}>
            Cancel
          </Button>
          <Button type="submit" loading={save.isPending}>
            Save expense
          </Button>
        </div>
      </form>
    </Modal>
  );
}
