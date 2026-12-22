import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { TextAreaField } from '../../components/ui/TextField';
import { ApiError } from '../../lib/api/http';
import { productKeys } from '../products/api';
import { saleKeys, voidSale, type Sale } from './api';

/** Tenant admin: cancel a sale. It stays on record as voided and its stock goes back. */
export function VoidSaleDialog({ sale, open, onClose }: { sale: Sale; open: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [reason, setReason] = useState('');
  const [touched, setTouched] = useState(false);

  const mutation = useMutation({
    mutationFn: () => voidSale(sale.id, reason.trim()),
    onSuccess: (updated) => {
      queryClient.setQueryData(saleKeys.detail(sale.id), updated);
      void queryClient.invalidateQueries({ queryKey: saleKeys.all });
      void queryClient.invalidateQueries({ queryKey: productKeys.all });
      toast.success(`Sale #${updated.saleNumber} voided. Its items are back in stock.`);
      onClose();
    },
  });

  const missing = reason.trim() === '';
  const error = mutation.error instanceof ApiError ? mutation.error.message : mutation.error ? 'Could not void the sale' : null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      busy={mutation.isPending}
      title={`Void sale #${sale.saleNumber}?`}
      description="The sale stays on record marked as voided, it is left out of totals, and all its items go back into stock. This cannot be undone."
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
        <TextAreaField
          id="void-reason"
          label="Reason"
          rows={3}
          maxLength={500}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="e.g. Customer returned the items"
          error={touched && missing ? 'Give a reason for voiding this sale' : undefined}
        />
        {error && <Alert>{error}</Alert>}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={mutation.isPending}>
            Keep sale
          </Button>
          <Button type="submit" variant="danger" loading={mutation.isPending}>
            Void sale
          </Button>
        </div>
      </form>
    </Modal>
  );
}
