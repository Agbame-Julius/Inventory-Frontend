import { useEffect, useState } from 'react';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { MoneyText } from '../../components/ui/MoneyText';
import { TextAreaField } from '../../components/ui/TextField';
import { ApiError } from '../../lib/api/http';
import { formatDate } from '../../lib/format';
import type { Payment } from './api';

/**
 * Admin only: undo a payment recorded by mistake. Nothing is deleted: a
 * reversal of the same amount is added (dated today) with the reason, and
 * the action is kept in the audit log.
 */
export function ReversePaymentDialog({
  payment,
  onClose,
  onSubmit,
  pending,
  error,
}: {
  payment: Payment | null;
  onClose: () => void;
  onSubmit: (reason: string) => void;
  pending: boolean;
  error: unknown;
}) {
  const [reason, setReason] = useState('');
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    setReason('');
    setTouched(false);
  }, [payment]);

  const missing = reason.trim() === '';
  const message = error instanceof ApiError ? error.message : error ? 'Could not reverse the payment.' : null;

  return (
    <Modal
      open={payment !== null}
      onClose={onClose}
      busy={pending}
      title="Reverse this payment?"
      description="The payment stays in the history; a reversal of the same amount is added and what is owed goes back up."
    >
      {payment && (
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            setTouched(true);
            if (!missing) {
              onSubmit(reason.trim());
            }
          }}
          className="space-y-4"
        >
          <div className="flex items-center justify-between rounded-lg bg-muted px-3 py-2.5 text-sm">
            <span className="text-muted-foreground">Paid on {formatDate(payment.paidOn)}</span>
            <MoneyText value={payment.amount} className="font-semibold" />
          </div>
          <TextAreaField
            label="Reason"
            rows={3}
            maxLength={500}
            placeholder="e.g. Recorded on the wrong sale"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            error={touched && missing ? 'Give a reason for the reversal' : undefined}
          />
          {message && <Alert>{message}</Alert>}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={onClose} disabled={pending}>
              Keep payment
            </Button>
            <Button type="submit" variant="danger" loading={pending}>
              Reverse payment
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
