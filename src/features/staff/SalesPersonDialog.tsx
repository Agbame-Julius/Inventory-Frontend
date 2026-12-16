import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { z } from 'zod';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { TextField } from '../../components/ui/TextField';
import { ApiError } from '../../lib/api/http';
import { createSalesPerson, updateSalesPerson, type SalesPerson } from './api';

const schema = z.object({
  fullName: z.string().trim().min(1, 'Enter a name').max(150),
  phone: z
    .string()
    .trim()
    .min(1, 'Enter a phone number')
    .regex(/^\+?[0-9\s\-()]{7,20}$/, 'Enter a valid phone number'),
  email: z.union([z.literal(''), z.string().trim().email('Enter a valid email address')]),
});
type Values = z.infer<typeof schema>;

interface Props {
  open: boolean;
  /** Edit this person; omit to create a new one. */
  salesPerson?: SalesPerson;
  onClose: () => void;
  onSaved: (saved: SalesPerson, created: boolean) => void;
}

export function SalesPersonDialog({ open, salesPerson, onClose, onSaved }: Props) {
  return (
    <Modal
      open={open}
      title={salesPerson ? `Edit ${salesPerson.fullName}` : 'Add sales person'}
      description={
        salesPerson
          ? 'The phone number is their login.'
          : 'They receive a temporary password by SMS and choose their own on first sign-in.'
      }
      onClose={onClose}
    >
      {open && <SalesPersonForm key={salesPerson?.id ?? 'new'} salesPerson={salesPerson} onClose={onClose} onSaved={onSaved} />}
    </Modal>
  );
}

function SalesPersonForm({ salesPerson, onClose, onSaved }: Omit<Props, 'open'>) {
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      fullName: salesPerson?.fullName ?? '',
      phone: salesPerson?.phone ?? '',
      email: salesPerson?.email ?? '',
    },
  });

  const mutation = useMutation({
    mutationFn: (v: Values) => {
      const input = { fullName: v.fullName, phone: v.phone, email: v.email || undefined };
      return salesPerson ? updateSalesPerson(salesPerson.id, input) : createSalesPerson(input);
    },
    onSuccess: (saved) => onSaved(saved, !salesPerson),
    onError: (error) => {
      if (error instanceof ApiError) {
        Object.entries(error.fieldErrors).forEach(([field, message]) => {
          if (field === 'fullName' || field === 'phone' || field === 'email') {
            setError(field, { message });
          }
        });
      }
    },
  });

  const general =
    mutation.error instanceof ApiError && Object.keys(mutation.error.fieldErrors).length === 0
      ? mutation.error.message
      : null;

  return (
    <form noValidate onSubmit={handleSubmit((v) => mutation.mutate(v))} className="space-y-4">
      {general && <Alert>{general}</Alert>}
      <TextField label="Full name" autoFocus error={errors.fullName?.message} {...register('fullName')} />
      <TextField label="Phone number" type="tel" inputMode="tel" error={errors.phone?.message} {...register('phone')} />
      <TextField
        label="Email (optional)"
        type="email"
        inputMode="email"
        error={errors.email?.message}
        {...register('email')}
      />
      <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onClose} disabled={mutation.isPending}>
          Cancel
        </Button>
        <Button type="submit" loading={mutation.isPending}>
          {salesPerson ? 'Save' : 'Add and send SMS'}
        </Button>
      </div>
    </form>
  );
}
