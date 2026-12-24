import { useEffect, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { MoneyText } from '../../components/ui/MoneyText';
import { SelectField, TextAreaField, TextField } from '../../components/ui/TextField';
import { ApiError } from '../../lib/api/http';
import { formatDate } from '../../lib/format';
import { PAYMENT_ACCOUNTS, PAYMENT_ACCOUNT_LABELS, accountForMethod, type PaymentAccount } from '../accounting/api';
import { DEBT_PAYMENT_LABELS, DEBT_PAYMENT_METHODS, type DebtPaymentMethod, type PaymentInput } from './api';

const MONEY = /^\d+(\.\d{1,2})?$/;

function schema(balance: number, earliest: string, today: string) {
  return z.object({
    amount: z
      .string()
      .trim()
      .min(1, 'Enter the amount paid')
      .regex(MONEY, 'Enter an amount like 25 or 25.50')
      .refine((v) => Number(v) > 0, 'Must be more than 0')
      .refine((v) => Number(v) <= balance + 1e-9, 'Can’t be more than what is still owed'),
    paidOn: z
      .string()
      .min(1, 'Choose the date')
      .refine((v) => v <= today, 'The payment date can’t be in the future')
      .refine((v) => v >= earliest, `Can’t be before ${formatDate(earliest)}`),
    method: z.enum(DEBT_PAYMENT_METHODS as [DebtPaymentMethod, ...DebtPaymentMethod[]]),
    account: z.enum(PAYMENT_ACCOUNTS as [PaymentAccount, ...PaymentAccount[]]),
    note: z.string().max(500, 'At most 500 characters').optional(),
  });
}

type Values = z.infer<ReturnType<typeof schema>>;

/**
 * Records a payment towards a credit sale or a purchase on credit. The
 * amount starts at the full balance (edit it for a part payment), the date at
 * today; it can't be in the future or before the sale / invoice date.
 */
export function RecordPaymentDialog({
  open,
  onClose,
  title,
  subject,
  balance,
  earliestDate,
  today,
  onSubmit,
  pending,
  error,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  /** "Sale #42 · Abena Kyei" */
  subject: string;
  balance: number;
  earliestDate: string;
  today: string;
  onSubmit: (input: PaymentInput) => void;
  pending: boolean;
  error: unknown;
}) {
  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors },
  } = useForm<Values>({
    resolver: zodResolver(schema(Number(balance), earliestDate, today)),
    defaultValues: { amount: Number(balance).toFixed(2), paidOn: today, method: 'CASH', account: 'CASH', note: '' },
  });
  // The account follows the method (card -> Bank/Card ...) until it is changed by hand.
  const accountTouched = useRef(false);
  const method = watch('method');
  useEffect(() => {
    if (!accountTouched.current) {
      setValue('account', accountForMethod(method));
    }
  }, [method, setValue]);

  useEffect(() => {
    if (open) {
      accountTouched.current = false;
      reset({ amount: Number(balance).toFixed(2), paidOn: today, method: 'CASH', account: 'CASH', note: '' });
    }
  }, [open, balance, today, reset]);
  const accountField = register('account');

  const amount = Number(watch('amount'));
  const part = Number.isFinite(amount) && amount > 0 && amount < Number(balance);
  const message =
    error instanceof ApiError ? error.message : error ? 'Could not record the payment. Please try again.' : null;

  return (
    <Modal open={open} onClose={onClose} busy={pending} title={title} description={subject}>
      <form noValidate onSubmit={handleSubmit((values) => onSubmit({ ...values, note: values.note || undefined }))} className="space-y-4">
        <div className="flex items-center justify-between rounded-lg bg-muted px-3 py-2.5 text-sm">
          <span className="text-muted-foreground">Still owed</span>
          <MoneyText value={balance} className="font-semibold" />
        </div>
        <TextField
          label="Amount"
          inputMode="decimal"
          autoComplete="off"
          error={errors.amount?.message}
          hint={part ? 'A part payment: the rest stays outstanding.' : 'Pays the full balance. Lower it for a part payment.'}
          {...register('amount')}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Date paid" type="date" min={earliestDate} max={today} error={errors.paidOn?.message} {...register('paidOn')} />
          <SelectField label="Paid by" error={errors.method?.message} {...register('method')}>
            {DEBT_PAYMENT_METHODS.map((m) => (
              <option key={m} value={m}>
                {DEBT_PAYMENT_LABELS[m]}
              </option>
            ))}
          </SelectField>
        </div>
        <SelectField
          label="Account"
          hint="Where the money went in or came out"
          error={errors.account?.message}
          {...accountField}
          onChange={(e) => {
            accountTouched.current = true;
            void accountField.onChange(e);
          }}
        >
          {PAYMENT_ACCOUNTS.map((a) => (
            <option key={a} value={a}>
              {PAYMENT_ACCOUNT_LABELS[a]}
            </option>
          ))}
        </SelectField>
        <TextAreaField label="Note" labelNote="optional" rows={2} maxLength={500} error={errors.note?.message} {...register('note')} />
        {message && <Alert>{message}</Alert>}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" loading={pending}>
            Record payment
          </Button>
        </div>
      </form>
    </Modal>
  );
}
