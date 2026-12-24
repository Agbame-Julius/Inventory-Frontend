import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { CalendarCheck, Info, PackagePlus, Scale } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { MoneyText } from '../../components/ui/MoneyText';
import { ErrorState, LoadingState, PageHeader } from '../../components/ui/States';
import { TextAreaField, TextField } from '../../components/ui/TextField';
import { todayIn } from '../../lib/dates';
import { formatDate } from '../../lib/format';
import { useAuth } from '../auth/AuthContext';
import { accountingKeys, fetchOpeningBalances, saveOpeningBalances, type OpeningBalances, type OpeningBalancesInput } from './api';
import { fieldErrorsOf, generalErrorOf } from './shared';

type Amounts = Omit<OpeningBalancesInput, 'startDate' | 'note'>;
const FIELDS: { key: keyof Amounts; label: string; hint?: string; signed?: boolean }[] = [
  { key: 'cash', label: 'Cash', signed: true },
  { key: 'mobileMoney', label: 'Mobile money', signed: true },
  { key: 'bank', label: 'Bank/Card', hint: 'Negative if overdrawn', signed: true },
  { key: 'otherAccount', label: 'Other account', signed: true },
  { key: 'receivables', label: 'Owed by customers', hint: 'Credit you gave before using the app' },
  { key: 'payables', label: 'Owed to suppliers', hint: 'Unpaid supplier invoices from before' },
  { key: 'otherAssets', label: 'Other assets', hint: 'Shelving, fridges, equipment, vehicles' },
  { key: 'otherLiabilities', label: 'Other liabilities', hint: 'Other debts due within a year' },
];

function toForm(o: OpeningBalances, today: string): OpeningBalancesInput {
  const str = (v: number) => (v ? v.toFixed(2) : '');
  return {
    startDate: o.startDate ?? o.firstTransactionDate ?? today,
    cash: str(o.cash),
    mobileMoney: str(o.mobileMoney),
    bank: str(o.bank),
    otherAccount: str(o.otherAccount),
    receivables: str(o.receivables),
    payables: str(o.payables),
    otherAssets: str(o.otherAssets),
    otherLiabilities: str(o.otherLiabilities),
    note: o.note ?? '',
  };
}

const num = (v: string) => (v.trim() === '' ? 0 : Number(v) || 0);

/**
 * One-time setup of what the business had and owed on the day it started
 * using the app. Opening owner's capital is worked out: assets minus
 * liabilities. Businesses starting from zero can skip it.
 */
export function OpeningBalancesPage() {
  const { user } = useAuth();
  const today = todayIn(user?.tenantTimezone);
  const queryClient = useQueryClient();
  const current = useQuery({ queryKey: accountingKeys.opening, queryFn: fetchOpeningBalances });
  const [form, setForm] = useState<OpeningBalancesInput | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (current.data && !form) {
      setForm(toForm(current.data, today));
    }
  }, [current.data, form, today]);

  const save = useMutation({
    mutationFn: (input: OpeningBalancesInput) => saveOpeningBalances(input),
    onSuccess: (saved) => {
      queryClient.setQueryData(accountingKeys.opening, saved);
      void queryClient.invalidateQueries({ queryKey: accountingKeys.all });
      setForm(toForm(saved, today));
      setErrors({});
      setConfirming(false);
      toast.success('Opening balances saved');
    },
    onError: (e) => {
      setErrors(fieldErrorsOf(e));
      setConfirming(false);
    },
  });

  if (current.isPending || !form) {
    return current.isError ? <ErrorState error={current.error} onRetry={() => void current.refetch()} /> : <LoadingState />;
  }
  const o = current.data!;
  const assets = num(form.cash) + num(form.mobileMoney) + num(form.bank) + num(form.otherAccount) + num(form.receivables) + num(form.otherAssets) + o.openingStockValue;
  const liabilities = num(form.payables) + num(form.otherLiabilities);
  const general = generalErrorOf(save.error, ['startDate', ...FIELDS.map((f) => f.key), 'note']);

  const validate = (): boolean => {
    const problems: Record<string, string> = {};
    if (!form.startDate) problems.startDate = 'Choose the start date';
    else if (form.startDate > today) problems.startDate = "The start date can't be in the future";
    else if (o.firstTransactionDate && form.startDate > o.firstTransactionDate)
      problems.startDate = `Your first transaction is dated ${formatDate(o.firstTransactionDate)}: the start date can't be after it`;
    for (const f of FIELDS) {
      const v = form[f.key].trim();
      if (v && !(f.signed ? /^-?\d{1,12}(\.\d{1,2})?$/ : /^\d{1,12}(\.\d{1,2})?$/).test(v)) {
        problems[f.key] = f.signed ? 'A number with at most 2 decimals' : 'A number of 0 or more, with at most 2 decimals';
      }
    }
    if (num(form.receivables) < o.debtorsCollected) problems.receivables = `${o.debtorsCollected.toFixed(2)} has already been collected; it can't be less`;
    if (num(form.payables) < o.creditorsPaid) problems.payables = `${o.creditorsPaid.toFixed(2)} has already been paid; it can't be less`;
    setErrors(problems);
    return Object.keys(problems).length === 0;
  };

  const submit = () => {
    if (!validate()) return;
    if (o.configured && o.hasTransactions) {
      setConfirming(true);
    } else {
      save.mutate(form);
    }
  };
  const set = (key: keyof OpeningBalancesInput, value: string) => setForm({ ...form, [key]: value });

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        back={{ to: '/reports/balance-sheet', label: 'Balance sheet' }}
        title="Opening balances"
        description="What the business had and owed on the day you started using the app. The balance sheet starts from here."
      />

      {!o.configured && (
        <Alert tone="info" title="Starting from zero?">
          You can skip this page. Everything then starts at zero on your first transaction
          {o.firstTransactionDate ? ` (${formatDate(o.firstTransactionDate)})` : ''}.
        </Alert>
      )}
      {o.configured && o.hasTransactions && (
        <Alert tone="warning" title="Transactions are already recorded">
          Changing the opening balances changes every balance sheet from {formatDate(o.startDate)} onwards. Each change is kept and logged.
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <form
          noValidate
          className="space-y-6"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <Card title="1. Start date" description="The day your opening balances are counted. It can't be after your first transaction.">
            <TextField
              label="Balances as at"
              type="date"
              max={o.firstTransactionDate && o.firstTransactionDate < today ? o.firstTransactionDate : today}
              value={form.startDate}
              disabled={o.hasOpeningStock}
              hint={o.hasOpeningStock ? 'Opening stock is recorded on this date; void it to move the date.' : undefined}
              onChange={(e) => set('startDate', e.target.value)}
              error={errors.startDate}
              className="max-w-xs"
            />
          </Card>

          <Card title="2. Money" description="What was in each account on that day.">
            <div className="grid gap-4 sm:grid-cols-2">
              {FIELDS.slice(0, 4).map((f) => (
                <TextField key={f.key} label={f.label} inputMode="decimal" placeholder="0.00" hint={f.hint} value={form[f.key]} onChange={(e) => set(f.key, e.target.value)} error={errors[f.key]} />
              ))}
            </div>
          </Card>

          <Card title="3. Owed and owned" description="Debts from before the app, and things the business owns other than stock.">
            <div className="grid gap-4 sm:grid-cols-2">
              {FIELDS.slice(4).map((f) => (
                <TextField key={f.key} label={f.label} inputMode="decimal" placeholder="0.00" hint={f.hint} value={form[f.key]} onChange={(e) => set(f.key, e.target.value)} error={errors[f.key]} />
              ))}
            </div>
          </Card>

          <Card title="4. Opening stock" description="Stock is not typed in here: record it as an opening-stock purchase dated the start date, so every product has its quantity and cost.">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm">
                Opening stock recorded: <MoneyText value={o.openingStockValue} className="font-semibold" />
              </p>
              <Button variant="secondary" asChild disabled={!o.configured}>
                <Link to="/purchases/new?opening=1" aria-disabled={!o.configured}>
                  <PackagePlus aria-hidden /> Record opening stock
                </Link>
              </Button>
            </div>
            {!o.configured && <p className="mt-2 text-sm text-muted-foreground">Save the start date first.</p>}
          </Card>

          <TextAreaField id="opening-note" label="Note" labelNote="optional" rows={2} maxLength={500} value={form.note ?? ''} onChange={(e) => set('note', e.target.value)} />
          {general && <Alert>{general}</Alert>}
          <div className="flex justify-end">
            <Button type="submit" loading={save.isPending}>
              <CalendarCheck aria-hidden /> Save opening balances
            </Button>
          </div>
        </form>

        <aside className="lg:sticky lg:top-20 lg:self-start">
          <Card title="Opening position">
            <dl className="space-y-2 text-sm">
              <Row label="Total assets" value={assets} />
              <Row label="Total liabilities" value={liabilities} />
              <div className="border-t border-border pt-2">
                <Row label="Opening owner's capital" value={assets - liabilities} strong />
              </div>
            </dl>
            <p className="mt-3 flex gap-2 text-xs text-muted-foreground">
              <Info className="size-4 shrink-0" aria-hidden />
              Worked out for you: everything the business owned minus everything it owed. Opening stock is included.
            </p>
            {o.configured && (
              <p className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
                <Scale className="size-4" aria-hidden />
                Saved by {o.recordedByName} on {formatDate(o.recordedAt?.slice(0, 10))} (version {o.version})
              </p>
            )}
          </Card>
        </aside>
      </div>

      <ConfirmDialog
        open={confirming}
        title="Change the opening balances?"
        confirmLabel="Save changes"
        loading={save.isPending}
        onConfirm={() => save.mutate(form)}
        onCancel={() => setConfirming(false)}
      >
        Transactions are already recorded after {formatDate(o.startDate)}. Every balance sheet from that day changes. The previous version is kept.
      </ConfirmDialog>
    </div>
  );
}

function Row({ label, value, strong = false }: { label: string; value: number; strong?: boolean }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className={strong ? 'font-medium text-foreground' : 'text-muted-foreground'}>{label}</dt>
      <dd>
        <MoneyText value={value} className={strong ? 'font-semibold' : ''} />
      </dd>
    </div>
  );
}
