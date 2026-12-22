import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Ban, HandCoins } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { MoneyText } from '../../components/ui/MoneyText';
import { ErrorState, LoadingState, PageHeader } from '../../components/ui/States';
import { formatDay, todayIn } from '../../lib/dates';
import { formatDate, formatDateTime } from '../../lib/format';
import { useAuth } from '../auth/AuthContext';
import { payPurchase, reversePurchasePayment, type Payment, type PaymentInput } from '../credit/api';
import { PaymentHistory } from '../credit/PaymentHistory';
import { RecordPaymentDialog } from '../credit/RecordPaymentDialog';
import { ReversePaymentDialog } from '../credit/ReversePaymentDialog';
import { payableKeys } from '../payables/api';
import { fetchPurchase, purchaseKeys, type Purchase } from './api';
import { PurchaseLines } from './PurchaseLines';
import { PurchasePaymentBadge } from './PurchaseStatusBadge';
import { VoidPurchaseDialog } from './VoidPurchaseDialog';

function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-2.5 first:pt-0 last:pb-0">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium text-foreground">{value}</dd>
    </div>
  );
}

export function PurchaseDetailPage() {
  const { purchaseId = '' } = useParams();
  const { user } = useAuth();
  const currency = user?.currencyCode;
  const [voiding, setVoiding] = useState(false);
  const purchase = useQuery({ queryKey: purchaseKeys.detail(purchaseId), queryFn: () => fetchPurchase(purchaseId) });

  if (purchase.isPending) {
    return <LoadingState />;
  }
  if (purchase.isError) {
    return <ErrorState error={purchase.error} onRetry={() => void purchase.refetch()} />;
  }
  const p = purchase.data;
  const credit = p.paymentType === 'CREDIT';
  const paymentsStand = credit && Number(p.amountPaid) > 0;

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        back={{ to: '/purchases?tab=history', label: 'Purchase history' }}
        title={`Invoice ${p.invoiceNumber}`}
        description={`${formatDay(p.purchaseDate)}${p.supplierName ? ` · ${p.supplierName}` : ''}`}
        actions={<PurchasePaymentBadge purchase={p} />}
      />

      <div className="space-y-6">
        {p.status === 'VOIDED' && (
          <Alert tone="warning" title="This purchase was voided">
            {formatDateTime(p.voidedAt, user?.tenantTimezone)}
            {p.voidedByName ? ` by ${p.voidedByName}` : ''}: {p.voidReason}. Its stock was taken back out; the prices it
            set were kept. It is not counted in totals.
          </Alert>
        )}

        <Card title={`${p.lineCount} item${p.lineCount === 1 ? '' : 's'}`}>
          <PurchaseLines items={p.items} currency={currency} />
        </Card>

        <div className="grid gap-6 sm:grid-cols-2">
          <Card title="Totals">
            <dl className="divide-y divide-border text-sm">
              <Row label="Total cost" value={<MoneyText value={p.totalCost} />} />
              <Row label="Total selling value" value={<MoneyText value={p.totalSelling} />} />
              <Row label="Expected profit" value={<MoneyText value={p.expectedProfit} />} />
            </dl>
          </Card>
          <Card title="Recorded">
            <dl className="divide-y divide-border text-sm">
              <Row label="By" value={p.createdByName ?? '—'} />
              <Row label="On" value={formatDateTime(p.createdAt, user?.tenantTimezone)} />
              <Row label="Payment" value={credit ? 'On credit' : 'Paid with the invoice'} />
              {p.supplierPhone && <Row label="Supplier phone" value={p.supplierPhone} />}
              {p.notes && <Row label="Notes" value={p.notes} />}
            </dl>
          </Card>
        </div>

        {credit && <SupplierPayments purchase={p} />}

        {p.status === 'RECORDED' && (
          <div className="space-y-3">
            {paymentsStand && (
              <Alert tone="info">
                Payments to the supplier have been recorded on this purchase, so it can’t be voided. Reverse the payments
                first, then void the purchase.
              </Alert>
            )}
            <div className="flex justify-end">
              <Button variant="danger" onClick={() => setVoiding(true)} disabled={paymentsStand}>
                <Ban aria-hidden />
                Void purchase
              </Button>
            </div>
          </div>
        )}
      </div>

      <VoidPurchaseDialog purchase={p} open={voiding} onClose={() => setVoiding(false)} />
    </div>
  );
}

/** What the supplier is owed and the payments made, with "Record payment" and reversal. */
function SupplierPayments({ purchase }: { purchase: Purchase }) {
  const { user } = useAuth();
  const zone = user?.tenantTimezone;
  const queryClient = useQueryClient();
  const [paying, setPaying] = useState(false);
  const [reversing, setReversing] = useState<Payment | null>(null);
  const open = purchase.status === 'RECORDED' && Number(purchase.balance) > 0;

  const refresh = (updated: Purchase) => {
    queryClient.setQueryData(purchaseKeys.detail(purchase.id), updated);
    void queryClient.invalidateQueries({ queryKey: purchaseKeys.all });
    void queryClient.invalidateQueries({ queryKey: payableKeys.all });
  };
  const pay = useMutation({
    mutationFn: (input: PaymentInput) => payPurchase(purchase.id, input),
    onSuccess: (updated) => {
      refresh(updated);
      toast.success(updated.paymentStatus === 'PAID' ? `Invoice ${updated.invoiceNumber} is now fully paid` : 'Payment recorded');
      setPaying(false);
    },
  });
  const reverse = useMutation({
    mutationFn: ({ payment, reason }: { payment: Payment; reason: string }) =>
      reversePurchasePayment(purchase.id, payment.id, reason),
    onSuccess: (updated) => {
      refresh(updated);
      toast.success('Payment reversed');
      setReversing(null);
    },
  });

  return (
    <Card
      title="Payments to the supplier"
      description={purchase.dueDate ? `Due ${formatDate(purchase.dueDate)}` : 'No due date'}
      actions={
        open && (
          <Button onClick={() => setPaying(true)}>
            <HandCoins aria-hidden />
            Record payment
          </Button>
        )
      }
    >
      <dl className="mb-4 grid grid-cols-3 gap-3 text-sm">
        <div className="rounded-lg bg-muted p-3">
          <dt className="text-xs text-muted-foreground">Owed</dt>
          <dd className="mt-0.5 font-semibold">
            <MoneyText value={purchase.totalCost} />
          </dd>
        </div>
        <div className="rounded-lg bg-muted p-3">
          <dt className="text-xs text-muted-foreground">Paid</dt>
          <dd className="mt-0.5 font-semibold">
            <MoneyText value={purchase.amountPaid} />
          </dd>
        </div>
        <div className="rounded-lg bg-muted p-3">
          <dt className="text-xs text-muted-foreground">Balance</dt>
          <dd className="mt-0.5 font-semibold">
            <MoneyText value={purchase.balance} tone={Number(purchase.balance) > 0 ? 'danger' : 'success'} />
          </dd>
        </div>
      </dl>
      <PaymentHistory
        payments={purchase.payments}
        canReverse={purchase.status === 'RECORDED'}
        onReverse={setReversing}
        timeZone={zone}
      />
      <RecordPaymentDialog
        open={paying}
        onClose={() => {
          setPaying(false);
          pay.reset();
        }}
        title="Record payment to supplier"
        subject={`Invoice ${purchase.invoiceNumber}${purchase.supplierName ? ` · ${purchase.supplierName}` : ''}`}
        balance={Number(purchase.balance)}
        earliestDate={purchase.purchaseDate}
        today={todayIn(zone)}
        onSubmit={(input) => pay.mutate(input)}
        pending={pay.isPending}
        error={pay.error}
      />
      <ReversePaymentDialog
        payment={reversing}
        onClose={() => {
          setReversing(null);
          reverse.reset();
        }}
        onSubmit={(reason) => reversing && reverse.mutate({ payment: reversing, reason })}
        pending={reverse.isPending}
        error={reverse.error}
      />
    </Card>
  );
}
