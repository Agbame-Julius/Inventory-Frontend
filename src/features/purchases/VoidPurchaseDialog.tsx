import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { ApiError } from '../../lib/api/http';
import { productKeys, stockKeys } from '../products/api';
import { purchaseKeys, voidPurchase, type Purchase } from './api';

/**
 * Tenant admin: reverse a purchase entered by mistake. Its stock is taken
 * back out; the prices and low-stock levels it set stay as they are.
 */
export function VoidPurchaseDialog({ purchase, open, onClose }: { purchase: Purchase; open: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [reason, setReason] = useState('');
  const [touched, setTouched] = useState(false);

  const mutation = useMutation({
    mutationFn: () => voidPurchase(purchase.id, reason.trim()),
    onSuccess: (updated) => {
      queryClient.setQueryData(purchaseKeys.detail(purchase.id), updated);
      void queryClient.invalidateQueries({ queryKey: purchaseKeys.all });
      void queryClient.invalidateQueries({ queryKey: productKeys.all });
      void queryClient.invalidateQueries({ queryKey: stockKeys.all });
      toast.success(`Invoice ${updated.invoiceNumber} voided. Its stock was taken back out.`);
      onClose();
    },
  });

  const missing = reason.trim() === '';
  const error =
    mutation.error instanceof ApiError ? mutation.error.message : mutation.error ? 'Could not void the purchase' : null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      busy={mutation.isPending}
      title={`Void invoice ${purchase.invoiceNumber}?`}
      description="The purchase stays on record marked as voided and is left out of totals. The quantities it added are taken back out of stock. This cannot be undone."
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setTouched(true);
          if (!missing) {
            mutation.mutate();
          }
        }}
        className="space-y-4"
      >
        <Alert tone="warning" title="Prices are not changed back">
          The cost prices, selling prices and low-stock levels this purchase set stay as they are. Check them on the
          products afterwards if they were wrong.
        </Alert>
        <div>
          <label htmlFor="void-purchase-reason" className="mb-1.5 block text-sm font-medium text-slate-700">
            Reason
          </label>
          <textarea
            id="void-purchase-reason"
            rows={3}
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            aria-invalid={touched && missing ? true : undefined}
            className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm"
            placeholder="e.g. Entered twice by mistake"
          />
          {touched && missing && <p className="mt-1.5 text-sm text-red-600">Give a reason for voiding this purchase</p>}
        </div>
        {error && <Alert>{error}</Alert>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={mutation.isPending}>
            Keep purchase
          </Button>
          <Button type="submit" variant="danger" loading={mutation.isPending}>
            Void purchase
          </Button>
        </div>
      </form>
    </Modal>
  );
}
