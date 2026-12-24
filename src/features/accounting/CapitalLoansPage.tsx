import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { ArrowDownLeft, ArrowUpRight, Ban, HandCoins, Landmark, PiggyBank, Plus, Wallet } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { DataTable, type Column } from '../../components/ui/DataTable';
import { DropdownMenuItem, RowActions } from '../../components/ui/DropdownMenu';
import { Modal } from '../../components/ui/Modal';
import { MoneyText } from '../../components/ui/MoneyText';
import { StatCard } from '../../components/ui/StatCard';
import { EmptyState, ErrorState, PageHeader } from '../../components/ui/States';
import { SkeletonCards } from '../../components/ui/Skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/ui/Tabs';
import { SelectField, TextAreaField, TextField } from '../../components/ui/TextField';
import { todayIn } from '../../lib/dates';
import { formatDate } from '../../lib/format';
import { useAuth } from '../auth/AuthContext';
import {
  CAPITAL_KIND_LABELS,
  PAYMENT_ACCOUNT_LABELS,
  accountingKeys,
  createCapitalEntry,
  createLoan,
  fetchCapitalEntries,
  fetchCapitalSummary,
  fetchLoans,
  repayLoan,
  voidCapitalEntry,
  voidLoan,
  voidRepayment,
  type CapitalEntry,
  type CapitalKind,
  type Loan,
  type LoanRepayment,
  type PaymentAccount,
} from './api';
import { AccountSelect, VoidEntryDialog, fieldErrorsOf, generalErrorOf } from './shared';

const MONEY = /^\d{1,12}(\.\d{1,2})?$/;

/**
 * The owner's money in and out of the business, loans and their
 * repayments, and settling the debts that existed before the app.
 */
export function CapitalLoansPage() {
  const { user } = useAuth();
  const today = todayIn(user?.tenantTimezone);
  const queryClient = useQueryClient();
  const summary = useQuery({ queryKey: accountingKeys.capitalSummary, queryFn: fetchCapitalSummary });
  const entries = useQuery({ queryKey: accountingKeys.capital, queryFn: fetchCapitalEntries });
  const loans = useQuery({ queryKey: accountingKeys.loans, queryFn: fetchLoans });
  const [entryKind, setEntryKind] = useState<CapitalKind | null>(null);
  const [newLoan, setNewLoan] = useState(false);
  const [repaying, setRepaying] = useState<Loan | null>(null);
  const [voidingEntry, setVoidingEntry] = useState<CapitalEntry | null>(null);
  const [voidingLoan, setVoidingLoan] = useState<Loan | null>(null);
  const [voidingRepayment, setVoidingRepayment] = useState<{ loan: Loan; repayment: LoanRepayment } | null>(null);
  const refresh = () => void queryClient.invalidateQueries({ queryKey: accountingKeys.all });

  const s = summary.data;
  const owner = (entries.data ?? []).filter((e) => e.kind === 'CAPITAL_INTRODUCED' || e.kind === 'DRAWING');
  const settlements = (entries.data ?? []).filter((e) => e.kind === 'DEBTOR_COLLECTED' || e.kind === 'CREDITOR_PAID');

  const entryColumns: Column<CapitalEntry>[] = [
    { key: 'date', header: 'Date', cell: (e) => formatDate(e.entryDate) },
    {
      key: 'kind',
      header: 'What',
      cell: (e) => (
        <span className="flex items-center gap-2">
          {CAPITAL_KIND_LABELS[e.kind]}
          {e.voided && <Badge tone="gray">Voided</Badge>}
        </span>
      ),
    },
    { key: 'note', header: 'Note', cell: (e) => <span className="text-muted-foreground">{e.voided ? e.voidReason : (e.note ?? '—')}</span> },
    { key: 'account', header: 'Account', cell: (e) => PAYMENT_ACCOUNT_LABELS[e.paymentAccount] },
    {
      key: 'amount',
      header: 'Amount',
      align: 'right',
      cell: (e) => (
        <MoneyText
          value={e.kind === 'DRAWING' || e.kind === 'CREDITOR_PAID' ? -e.amount : e.amount}
          strike={e.voided}
          className="font-medium"
        />
      ),
    },
  ];
  const entryTable = (rows: CapitalEntry[], label: string, empty: string) => (
    <DataTable
      label={label}
      columns={entryColumns}
      rows={entries.isPending ? undefined : rows}
      rowKey={(e) => e.id}
      loading={entries.isPending}
      error={entries.error}
      onRetry={() => void entries.refetch()}
      rowActions={(e) =>
        e.voided ? null : (
          <RowActions label={`Actions for ${CAPITAL_KIND_LABELS[e.kind]} of ${formatDate(e.entryDate)}`}>
            <DropdownMenuItem danger onSelect={() => setVoidingEntry(e)}>
              <Ban aria-hidden /> Void
            </DropdownMenuItem>
          </RowActions>
        )
      }
      mobileCard={(e) => (
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-medium">
              {CAPITAL_KIND_LABELS[e.kind]} {e.voided && <Badge tone="gray">Voided</Badge>}
            </p>
            <p className="text-sm text-muted-foreground">
              {formatDate(e.entryDate)} · {PAYMENT_ACCOUNT_LABELS[e.paymentAccount]}
            </p>
          </div>
          <MoneyText value={e.amount} strike={e.voided} className="font-semibold" />
        </div>
      )}
      empty={<EmptyState title={empty} icon={PiggyBank} />}
    />
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Capital and loans"
        description="Money the owner puts in or takes out, money borrowed and repaid. None of it is profit or an expense."
        actions={
          <>
            <Button variant="secondary" onClick={() => setNewLoan(true)}>
              <Landmark aria-hidden /> Record loan
            </Button>
            <Button onClick={() => setEntryKind('CAPITAL_INTRODUCED')}>
              <Plus aria-hidden /> Owner money in / out
            </Button>
          </>
        }
      />

      {summary.isPending ? (
        <SkeletonCards count={4} />
      ) : summary.isError ? (
        <ErrorState error={summary.error} onRetry={() => void summary.refetch()} />
      ) : (
        s && (
          <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Capital introduced" icon={ArrowDownLeft} tone="success" value={<MoneyText value={s.capitalIntroduced} />} note="Since the start of the books" />
            <StatCard label="Drawings" icon={ArrowUpRight} tone="warning" value={<MoneyText value={s.drawings} />} note="Taken out by the owner" />
            <StatCard label="Short-term loans owed" icon={HandCoins} value={<MoneyText value={s.shortTermLoans} />} note="Due within a year" />
            <StatCard label="Long-term loans owed" icon={Landmark} value={<MoneyText value={s.longTermLoans} />} note="Due after a year" />
          </dl>
        )
      )}

      <Tabs defaultValue="owner">
        <TabsList label="Capital and loans">
          <TabsTrigger value="owner">
            <Wallet aria-hidden /> Owner
          </TabsTrigger>
          <TabsTrigger value="loans">
            <Landmark aria-hidden /> Loans
          </TabsTrigger>
          <TabsTrigger value="opening">
            <HandCoins aria-hidden /> Opening debts
          </TabsTrigger>
        </TabsList>

        <TabsContent value="owner" className="mt-6">
          <Card
            padded={false}
            title="Capital and drawings"
            description="Capital introduced raises the owner's stake; drawings lower it."
            actions={
              <div className="flex gap-2">
                <Button size="sm" variant="secondary" onClick={() => setEntryKind('DRAWING')}>
                  Record drawing
                </Button>
                <Button size="sm" onClick={() => setEntryKind('CAPITAL_INTRODUCED')}>
                  Record capital
                </Button>
              </div>
            }
          >
            {entryTable(owner, 'Capital and drawings', 'No capital or drawings recorded')}
          </Card>
        </TabsContent>

        <TabsContent value="loans" className="mt-6 space-y-4">
          {loans.isPending ? (
            <SkeletonCards count={2} />
          ) : loans.isError ? (
            <ErrorState error={loans.error} onRetry={() => void loans.refetch()} />
          ) : loans.data && loans.data.length > 0 ? (
            loans.data.map((loan) => (
              <LoanCard
                key={loan.id}
                loan={loan}
                onRepay={() => setRepaying(loan)}
                onVoid={() => setVoidingLoan(loan)}
                onVoidRepayment={(repayment) => setVoidingRepayment({ loan, repayment })}
              />
            ))
          ) : (
            <Card>
              <EmptyState title="No loans" icon={Landmark} action={<Button onClick={() => setNewLoan(true)}>Record loan</Button>}>
                Record money borrowed from a bank, a credit union or family, and repay it here.
              </EmptyState>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="opening" className="mt-6">
          <Card
            padded={false}
            title="Debts from before the app"
            description={
              s?.openingBalancesSet ? (
                <>
                  Opening debtors still owe <MoneyText value={s.openingDebtorsLeft} className="font-medium text-foreground" />; you still owe opening creditors{' '}
                  <MoneyText value={s.openingCreditorsLeft} className="font-medium text-foreground" />.
                </>
              ) : (
                <>
                  Set the <Link to="/accounting/opening-balances" className="font-medium text-primary hover:underline">opening balances</Link> first.
                </>
              )
            }
            actions={
              s?.openingBalancesSet ? (
                <div className="flex gap-2">
                  <Button size="sm" variant="secondary" disabled={!s.openingCreditorsLeft} onClick={() => setEntryKind('CREDITOR_PAID')}>
                    Pay a creditor
                  </Button>
                  <Button size="sm" disabled={!s.openingDebtorsLeft} onClick={() => setEntryKind('DEBTOR_COLLECTED')}>
                    Collect from a debtor
                  </Button>
                </div>
              ) : null
            }
          >
            {entryTable(settlements, 'Opening debt settlements', 'Nothing collected or paid yet')}
          </Card>
        </TabsContent>
      </Tabs>

      {entryKind && <CapitalEntryDialog kind={entryKind} today={today} onKindChange={setEntryKind} onClose={() => setEntryKind(null)} onSaved={refresh} />}
      {newLoan && <LoanDialog today={today} onClose={() => setNewLoan(false)} onSaved={refresh} />}
      {repaying && <RepayDialog loan={repaying} today={today} onClose={() => setRepaying(null)} onSaved={refresh} />}
      {voidingEntry && (
        <VoidEntryDialog
          open
          title={`Void this ${CAPITAL_KIND_LABELS[voidingEntry.kind].toLowerCase()}?`}
          description="It stays on record as voided and comes off the books today."
          confirmLabel="Void"
          onVoid={(reason) => voidCapitalEntry(voidingEntry.id, reason)}
          onDone={refresh}
          onClose={() => setVoidingEntry(null)}
        />
      )}
      {voidingLoan && (
        <VoidEntryDialog
          open
          title={`Void the loan from ${voidingLoan.lender}?`}
          description="Only a loan with no repayments can be voided. It stays on record and comes off the books today."
          confirmLabel="Void loan"
          onVoid={(reason) => voidLoan(voidingLoan.id, reason)}
          onDone={refresh}
          onClose={() => setVoidingLoan(null)}
        />
      )}
      {voidingRepayment && (
        <VoidEntryDialog
          open
          title="Void this repayment?"
          description={`The ${formatDate(voidingRepayment.repayment.paidOn)} repayment to ${voidingRepayment.loan.lender} is owed again.`}
          confirmLabel="Void repayment"
          onVoid={(reason) => voidRepayment(voidingRepayment.loan.id, voidingRepayment.repayment.id, reason)}
          onDone={refresh}
          onClose={() => setVoidingRepayment(null)}
        />
      )}
    </div>
  );
}

function LoanCard({
  loan,
  onRepay,
  onVoid,
  onVoidRepayment,
}: {
  loan: Loan;
  onRepay: () => void;
  onVoid: () => void;
  onVoidRepayment: (r: LoanRepayment) => void;
}) {
  const paidShare = loan.principal > 0 ? Math.min(1, loan.repaid / loan.principal) : 0;
  const activeRepayments = loan.repayments.filter((r) => !r.voided);
  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-base font-semibold">
            {loan.lender}
            <Badge tone={loan.term === 'SHORT' ? 'amber' : 'blue'}>{loan.term === 'SHORT' ? 'Short-term' : 'Long-term'}</Badge>
            {loan.voided && <Badge tone="gray">Voided</Badge>}
            {!loan.voided && loan.outstanding === 0 && <Badge tone="green">Repaid</Badge>}
          </p>
          <p className="text-sm text-muted-foreground">
            Received {formatDate(loan.receivedOn)} into {PAYMENT_ACCOUNT_LABELS[loan.paymentAccount]}
            {loan.dueDate ? ` · due ${formatDate(loan.dueDate)}` : ''}
          </p>
        </div>
        <div className="text-right">
          <p className="text-xs text-muted-foreground">Still owed</p>
          <MoneyText value={loan.outstanding} className="text-xl font-semibold" />
          <p className="text-xs text-muted-foreground">
            of <MoneyText value={loan.principal} />
          </p>
        </div>
      </div>
      {!loan.voided && (
        <div className="mt-3 h-2 rounded-full bg-muted" role="img" aria-label={`${Math.round(paidShare * 100)}% repaid`}>
          <div className="h-2 rounded-full bg-success" style={{ width: `${paidShare * 100}%` }} />
        </div>
      )}
      {loan.repayments.length > 0 && (
        <ul className="mt-4 divide-y divide-border rounded-lg border border-border text-sm" aria-label={`Repayments to ${loan.lender}`}>
          {loan.repayments.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 px-3 py-2">
              <span className={r.voided ? 'text-muted-foreground line-through' : ''}>
                {formatDate(r.paidOn)} · {PAYMENT_ACCOUNT_LABELS[r.paymentAccount]}
                {r.voided && r.voidReason ? ` (voided: ${r.voidReason})` : ''}
              </span>
              <span className="flex items-center gap-2">
                <MoneyText value={r.amount} strike={r.voided} />
                {!r.voided && (
                  <Button size="sm" variant="ghost" onClick={() => onVoidRepayment(r)} aria-label={`Void the repayment of ${formatDate(r.paidOn)}`}>
                    <Ban aria-hidden />
                  </Button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      {!loan.voided && (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button size="sm" onClick={onRepay} disabled={loan.outstanding <= 0}>
            Record repayment
          </Button>
          {activeRepayments.length === 0 && (
            <Button size="sm" variant="ghost" className="text-danger" onClick={onVoid}>
              Void loan
            </Button>
          )}
        </div>
      )}
    </Card>
  );
}

function CapitalEntryDialog({
  kind,
  today,
  onKindChange,
  onClose,
  onSaved,
}: {
  kind: CapitalKind;
  today: string;
  onKindChange: (kind: CapitalKind) => void;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [date, setDate] = useState(today);
  const [amount, setAmount] = useState('');
  const [account, setAccount] = useState<PaymentAccount>(kind === 'CREDITOR_PAID' ? 'BANK' : 'CASH');
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const owner = kind === 'CAPITAL_INTRODUCED' || kind === 'DRAWING';
  const save = useMutation({
    mutationFn: () => createCapitalEntry({ kind, entryDate: date, amount: amount.trim(), paymentAccount: account, note: note.trim() || undefined }),
    onSuccess: () => {
      toast.success(`${CAPITAL_KIND_LABELS[kind]} recorded`);
      onSaved();
      onClose();
    },
    onError: (e) => setErrors(fieldErrorsOf(e)),
  });
  const general = generalErrorOf(save.error, ['entryDate', 'amount', 'paymentAccount', 'note']);
  const into = kind === 'CAPITAL_INTRODUCED' || kind === 'DEBTOR_COLLECTED';
  return (
    <Modal open onClose={onClose} busy={save.isPending} title={CAPITAL_KIND_LABELS[kind]}>
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const problems: Record<string, string> = {};
          if (!date || date > today) problems.entryDate = "Choose a date that isn't in the future";
          if (!MONEY.test(amount.trim()) || Number(amount) <= 0) problems.amount = 'Enter an amount more than 0';
          setErrors(problems);
          if (Object.keys(problems).length === 0) save.mutate();
        }}
      >
        {owner && (
          <SelectField label="What happened" value={kind} onChange={(e) => onKindChange(e.target.value as CapitalKind)}>
            <option value="CAPITAL_INTRODUCED">The owner put money in</option>
            <option value="DRAWING">The owner took money out</option>
          </SelectField>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Date" type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} error={errors.entryDate} />
          <TextField label="Amount" inputMode="decimal" placeholder="0.00" value={amount} onChange={(e) => setAmount(e.target.value)} error={errors.amount} />
        </div>
        <AccountSelect label={into ? 'Into' : 'From'} value={account} onChange={(e) => setAccount(e.target.value as PaymentAccount)} />
        <TextAreaField id="capital-note" label="Note" labelNote="optional" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        {general && <Alert>{general}</Alert>}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={save.isPending}>
            Cancel
          </Button>
          <Button type="submit" loading={save.isPending}>
            Save
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function LoanDialog({ today, onClose, onSaved }: { today: string; onClose: () => void; onSaved: () => void }) {
  const [lender, setLender] = useState('');
  const [term, setTerm] = useState<'SHORT' | 'LONG'>('SHORT');
  const [date, setDate] = useState(today);
  const [principal, setPrincipal] = useState('');
  const [account, setAccount] = useState<PaymentAccount>('BANK');
  const [due, setDue] = useState('');
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = useMutation({
    mutationFn: () =>
      createLoan({ lender: lender.trim(), term, receivedOn: date, principal: principal.trim(), paymentAccount: account, dueDate: due || undefined, note: note.trim() || undefined }),
    onSuccess: () => {
      toast.success('Loan recorded');
      onSaved();
      onClose();
    },
    onError: (e) => setErrors(fieldErrorsOf(e)),
  });
  const general = generalErrorOf(save.error, ['lender', 'term', 'receivedOn', 'principal', 'paymentAccount', 'dueDate', 'note']);
  return (
    <Modal open onClose={onClose} busy={save.isPending} title="Record a loan" description="Money borrowed. Repayments of it are recorded on the loan; interest is an expense.">
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const problems: Record<string, string> = {};
          if (!lender.trim()) problems.lender = 'Enter who lent the money';
          if (!date || date > today) problems.receivedOn = "Choose a date that isn't in the future";
          if (!MONEY.test(principal.trim()) || Number(principal) <= 0) problems.principal = 'Enter an amount more than 0';
          if (due && due < date) problems.dueDate = "Can't be before the loan was received";
          setErrors(problems);
          if (Object.keys(problems).length === 0) save.mutate();
        }}
      >
        <TextField label="Lender" value={lender} maxLength={200} onChange={(e) => setLender(e.target.value)} error={errors.lender} />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField label="Term" value={term} onChange={(e) => setTerm(e.target.value as 'SHORT' | 'LONG')} hint="Short-term: repaid within 12 months">
            <option value="SHORT">Short-term</option>
            <option value="LONG">Long-term</option>
          </SelectField>
          <TextField label="Amount received" inputMode="decimal" placeholder="0.00" value={principal} onChange={(e) => setPrincipal(e.target.value)} error={errors.principal} />
          <TextField label="Received on" type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} error={errors.receivedOn} />
          <TextField label="Due date" labelNote="optional" type="date" min={date} value={due} onChange={(e) => setDue(e.target.value)} error={errors.dueDate} />
        </div>
        <AccountSelect label="Received into" value={account} onChange={(e) => setAccount(e.target.value as PaymentAccount)} />
        <TextAreaField id="loan-note" label="Note" labelNote="optional" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        {general && <Alert>{general}</Alert>}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={save.isPending}>
            Cancel
          </Button>
          <Button type="submit" loading={save.isPending}>
            Save loan
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function RepayDialog({ loan, today, onClose, onSaved }: { loan: Loan; today: string; onClose: () => void; onSaved: () => void }) {
  const [date, setDate] = useState(today);
  const [amount, setAmount] = useState(loan.outstanding.toFixed(2));
  const [account, setAccount] = useState<PaymentAccount>(loan.paymentAccount);
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = useMutation({
    mutationFn: () => repayLoan(loan.id, { paidOn: date, amount: amount.trim(), paymentAccount: account, note: note.trim() || undefined }),
    onSuccess: () => {
      toast.success('Repayment recorded');
      onSaved();
      onClose();
    },
    onError: (e) => setErrors(fieldErrorsOf(e)),
  });
  const general = generalErrorOf(save.error, ['paidOn', 'amount', 'paymentAccount', 'note']);
  return (
    <Modal open onClose={onClose} busy={save.isPending} title={`Repay ${loan.lender}`} description={<>Still owed: <MoneyText value={loan.outstanding} className="font-medium text-foreground" /></>}>
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const problems: Record<string, string> = {};
          if (!date || date > today) problems.paidOn = "Choose a date that isn't in the future";
          else if (date < loan.receivedOn) problems.paidOn = "Can't be before the loan was received";
          if (!MONEY.test(amount.trim()) || Number(amount) <= 0) problems.amount = 'Enter an amount more than 0';
          else if (Number(amount) > loan.outstanding + 1e-9) problems.amount = `Only ${loan.outstanding.toFixed(2)} is still owed`;
          setErrors(problems);
          if (Object.keys(problems).length === 0) save.mutate();
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} error={errors.amount} hint="Principal only; record interest as an expense." />
          <TextField label="Paid on" type="date" min={loan.receivedOn} max={today} value={date} onChange={(e) => setDate(e.target.value)} error={errors.paidOn} />
        </div>
        <AccountSelect label="Paid from" value={account} onChange={(e) => setAccount(e.target.value as PaymentAccount)} />
        <TextAreaField id="repay-note" label="Note" labelNote="optional" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        {general && <Alert>{general}</Alert>}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={save.isPending}>
            Cancel
          </Button>
          <Button type="submit" loading={save.isPending}>
            Save repayment
          </Button>
        </div>
      </form>
    </Modal>
  );
}
