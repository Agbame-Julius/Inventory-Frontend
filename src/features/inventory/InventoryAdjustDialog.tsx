import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { z } from 'zod';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { TextField } from '../../components/ui/TextField';
import { ApiError } from '../../lib/api/http';
import { formatQuantity } from '../../lib/format';
import { adjustInventory, type InventoryAdjustmentResult } from '../products/api';
import { allowsFractions, isValidQuantity } from '../products/units';

/** What the dialog needs to know about the product. */
export interface AdjustableProduct {
  id: string;
  name: string;
  unit: string;
  stockQuantity: number;
}

function buildSchema(unit: string, stock: number) {
  return z
    .object({ quantity: z.string().trim(), reason: z.string().trim().max(500) })
    .superRefine((v, ctx) => {
      const hint = allowsFractions(unit) ? 'up to 3 decimals' : `a whole number of ${unit}`;
      if (!isValidQuantity(unit, v.quantity)) {
        ctx.addIssue({ code: 'custom', path: ['quantity'], message: `Enter ${hint}` });
      } else {
        const q = Number(v.quantity);
        if (q === 0) {
          ctx.addIssue({ code: 'custom', path: ['quantity'], message: 'Enter a positive or negative quantity' });
        } else if (q < 0 && -q > stock) {
          ctx.addIssue({ code: 'custom', path: ['quantity'], message: `Only ${formatQuantity(stock, unit)} in stock` });
        }
      }
      if (v.reason === '') {
        ctx.addIssue({ code: 'custom', path: ['reason'], message: 'Give a reason for this change' });
      }
    });
}

interface Props {
  product: AdjustableProduct | null;
  onClose: () => void;
  onSaved: (result: InventoryAdjustmentResult) => void;
}

/**
 * Manual stock correction (count, damage, expiry, a customer return): a
 * signed quantity and a reason, recorded as an adjustment in the ledger.
 * Goods from a supplier are recorded as a purchase instead.
 */
export function InventoryAdjustDialog({ product, onClose, onSaved }: Props) {
  return (
    <Modal
      open={product !== null}
      onClose={onClose}
      title={product ? `Adjust stock: ${product.name}` : 'Adjust stock'}
      description="Correct the quantity, e.g. after a count or for damaged goods. Use a minus sign to remove stock. Goods from a supplier are recorded as a purchase."
    >
      {product && <AdjustForm product={product} onClose={onClose} onSaved={onSaved} key={product.id} />}
    </Modal>
  );
}

function AdjustForm({ product, onClose, onSaved }: { product: AdjustableProduct } & Omit<Props, 'product'>) {
  const stock = Number(product.stockQuantity);
  const {
    register,
    handleSubmit,
    watch,
    setError,
    formState: { errors },
  } = useForm<{ quantity: string; reason: string }>({
    resolver: zodResolver(buildSchema(product.unit, stock)),
    defaultValues: { quantity: '', reason: '' },
  });

  const mutation = useMutation({
    mutationFn: (values: { quantity: string; reason: string }) =>
      adjustInventory(product.id, values.quantity.trim(), values.reason.trim()),
    onSuccess: (result) => onSaved(result),
    onError: (error) => {
      if (error instanceof ApiError && error.fieldErrors.quantity) {
        setError('quantity', { message: error.fieldErrors.quantity });
      }
    },
  });

  const change = Number(watch('quantity'));
  const after = Number.isFinite(change) && watch('quantity').trim() !== '' ? stock + change : null;
  const apiError = mutation.error instanceof ApiError && !mutation.error.fieldErrors.quantity ? mutation.error.message : null;

  return (
    <form noValidate onSubmit={handleSubmit((values) => mutation.mutate(values))} className="space-y-4">
      <p className="text-sm text-muted-foreground">
        In stock now: <span className="font-medium text-foreground">{formatQuantity(stock, product.unit)}</span>
      </p>
      <TextField
        label={`Change (${product.unit})`}
        inputMode="decimal"
        placeholder="e.g. -2 or 5"
        autoFocus
        error={errors.quantity?.message}
        hint={after !== null && after >= 0 ? `Stock after: ${formatQuantity(after, product.unit)}` : undefined}
        {...register('quantity')}
      />
      <div>
        <label htmlFor="adjust-reason" className="mb-1.5 block text-sm font-medium text-foreground">
          Reason
        </label>
        <textarea
          id="adjust-reason"
          rows={2}
          maxLength={500}
          placeholder="e.g. Two bottles broken in storage"
          aria-invalid={errors.reason ? true : undefined}
          className="block w-full rounded-lg border border-input px-3 py-2 text-base sm:text-sm"
          {...register('reason')}
        />
        {errors.reason?.message && <p className="mt-1.5 text-sm text-danger">{errors.reason.message}</p>}
      </div>
      {apiError && <Alert>{apiError}</Alert>}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose} disabled={mutation.isPending}>
          Cancel
        </Button>
        <Button type="submit" loading={mutation.isPending}>
          Save
        </Button>
      </div>
    </form>
  );
}
