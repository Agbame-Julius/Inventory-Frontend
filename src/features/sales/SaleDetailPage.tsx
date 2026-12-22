import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { ArrowLeft, Ban, HandCoins, Printer } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { MoneyText } from '../../components/ui/MoneyText';
import { ErrorState, LoadingState } from '../../components/ui/States';
import { todayIn } from '../../lib/dates';
import { useAuth } from '../auth/AuthContext';
import { paySale, reverseSalePayment, type Payment, type PaymentInput } from '../credit/api';
import { PaymentHistory } from '../credit/PaymentHistory';
import { RecordPaymentDialog } from '../credit/RecordPaymentDialog';
import { ReversePaymentDialog } from '../credit/ReversePaymentDialog';
import { debtorKeys } from '../debtors/api';
import { fetchSale, saleKeys, type Sale } from './api';
import { SaleReceipt } from './SaleReceipt';
import { VoidSaleDialog } from './VoidSaleDialog';

/**
 * One sale. Sales persons reach their own sales; the admin any sale, and can
 * void it. A credit sale also shows what is owed, its payments and "Record
 * payment" (sales persons on their own sales, the admin on any); only the
 * admin can reverse a payment.
 */
export function SaleDetailPage() {
  const { saleId = '' } = useParams();
  const { pathname } = useLocation();
  const { user } = useAuth();
  const isAdmin = user?.role === 'TENANT_ADMIN';
  const [voiding, setVoiding] = useState(false);
  const sale = useQuery({ queryKey: saleKeys.detail(saleId), queryFn: () => fetchSale(saleId) });
  const back = pathname.startsWith('/debtors')
    ? { to: '/debtors', label: 'Debtors' }
    : isAdmin
      ? { to: '/sales', label: 'All sales' }
      : { to: '/my-sales', label: 'My sales' };

  const credit = sale.data?.paymentMethod === 'CREDIT';
  const hasPayments = Number(sale.data?.amountPaid ?? 0) > 0;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link to={back.to} className="inline-flex items-center gap-1 rounded text-sm font-medium text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" aria-hidden />
          {back.label}
        </Link>
        {sale.isSuccess && (
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => window.print()}>
              <Printer aria-hidden />
              Print
            </Button>
            {isAdmin && sale.data.status === 'COMPLETED' && (
              <Button variant="danger" onClick={() => setVoiding(true)} disabled={credit && hasPayments}>
                <Ban aria-hidden />
                Void sale
              </Button>
            )}
          </div>
        )}
      </div>
      {sale.isPending && <LoadingState />}
      {sale.isError && <ErrorState error={sale.error} onRetry={() => void sale.refetch()} />}
      {sale.isSuccess && (
        <>
          {isAdmin && credit && hasPayments && sale.data.status === 'COMPLETED' && (
            <Alert tone="info" className="print:hidden">
              Payments have been recorded on this credit sale, so it can’t be voided. Reverse the payments first, then void
              the sale.
            </Alert>
          )}
          <Card className="print:border-0 print:shadow-none">
            <SaleReceipt sale={sale.data} />
          </Card>
          {credit && <CreditPanel sale={sale.data} canReverse={isAdmin} />}
          {isAdmin && <VoidSaleDialog sale={sale.data} open={voiding} onClose={() => setVoiding(false)} />}
        </>
      )}
    </div>
  );
}

function CreditPanel({ sale, canReverse }: { sale: Sale; canReverse: boolean }) {
  const { user } = useAuth();
  const zone = user?.tenantTimezone;
  const queryClient = useQueryClient();
  const [paying, setPaying] = useState(false);
  const [reversing, setReversing] = useState<Payment | null>(null);
  const today = todayIn(zone);
  const soldOn = todayIn(zone, new Date(sale.soldAt));
  const open = sale.status === 'COMPLETED' && Number(sale.balance) > 0;

  const refresh = (updated: Sale) => {
    queryClient.setQueryData(saleKeys.detail(sale.id), updated);
    void queryClient.invalidateQueries({ queryKey: saleKeys.all });
    void queryClient.invalidateQueries({ queryKey: debtorKeys.all });
  };

  const pay = useMutation({
    mutationFn: (input: PaymentInput) => paySale(sale.id, input),
    onSuccess: (updated) => {
      refresh(updated);
      toast.success(
        updated.paymentStatus === 'PAID' ? `Sale #${updated.saleNumber} is now fully paid` : 'Payment recorded',
      );
      setPaying(false);
    },
  });

  const reverse = useMutation({
    mutationFn: ({ payment, reason }: { payment: Payment; reason: string }) => reverseSalePayment(sale.id, payment.id, reason),
    onSuccess: (updated) => {
      refresh(updated);
      toast.success('Payment reversed');
      setReversing(null);
    },
  });

  return (
    <Card
      title="Payments"
      className="print:hidden"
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
          <dt className="text-xs text-muted-foreground">Total</dt>
          <dd className="mt-0.5 font-semibold">
            <MoneyText value={sale.totalAmount} />
          </dd>
        </div>
        <div className="rounded-lg bg-muted p-3">
          <dt className="text-xs text-muted-foreground">Paid</dt>
          <dd className="mt-0.5 font-semibold">
            <MoneyText value={sale.amountPaid} />
          </dd>
        </div>
        <div className="rounded-lg bg-muted p-3">
          <dt className="text-xs text-muted-foreground">Balance</dt>
          <dd className="mt-0.5 font-semibold">
            <MoneyText value={sale.balance} tone={Number(sale.balance) > 0 ? 'danger' : 'success'} />
          </dd>
        </div>
      </dl>
      <PaymentHistory
        payments={sale.payments}
        canReverse={canReverse && sale.status === 'COMPLETED'}
        onReverse={setReversing}
        timeZone={zone}
      />
      <RecordPaymentDialog
        open={paying}
        onClose={() => {
          setPaying(false);
          pay.reset();
        }}
        title="Record payment"
        subject={`Sale #${sale.saleNumber}${sale.customer ? ` · ${sale.customer.name}` : ''}`}
        balance={Number(sale.balance)}
        earliestDate={soldOn}
        today={today}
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
