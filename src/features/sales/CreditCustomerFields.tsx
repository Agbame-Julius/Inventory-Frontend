import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, UserCheck } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { MoneyText } from '../../components/ui/MoneyText';
import { TextField } from '../../components/ui/TextField';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { formatNumber } from '../../lib/format';
import { lookupCustomer } from '../credit/api';

export interface CreditCustomer {
  name: string;
  phone: string;
  dueDate: string;
}

/** Loose check before the server's: at least 7 digits. */
export function phoneLooksValid(phone: string): boolean {
  return phone.replace(/\D/g, '').length >= 7;
}

/**
 * Customer, phone and due date of a credit sale. A known phone number brings
 * up the customer's stored name and what they already owe the business, as a
 * warning before more credit is given.
 */
export function CreditCustomerFields({
  value,
  onChange,
  today,
  errors,
}: {
  value: CreditCustomer;
  onChange: (value: CreditCustomer) => void;
  today: string;
  errors: Partial<Record<'name' | 'phone' | 'dueDate', string>>;
}) {
  const phone = useDebouncedValue(value.phone.trim(), 400);
  const lookup = useQuery({
    queryKey: ['customers', 'lookup', phone],
    queryFn: () => lookupCustomer(phone),
    enabled: phoneLooksValid(phone),
    staleTime: 30_000,
  });
  const known = lookup.data?.customer;

  // A known customer keeps the name on record.
  useEffect(() => {
    if (known && value.name !== known.name) {
      onChange({ ...value, name: known.name });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [known?.id]);

  return (
    <fieldset className="space-y-3 rounded-lg border border-border bg-muted/40 p-3">
      <legend className="px-1 text-sm font-medium">Customer</legend>
      <TextField
        label="Phone number"
        type="tel"
        inputMode="tel"
        autoComplete="off"
        placeholder="e.g. 024 123 4567"
        value={value.phone}
        onChange={(e) => onChange({ ...value, phone: e.target.value })}
        error={errors.phone ?? (lookup.data && !lookup.data.valid ? 'Enter a valid phone number' : undefined)}
      />
      <TextField
        label="Customer name"
        autoComplete="off"
        value={value.name}
        readOnly={Boolean(known)}
        onChange={(e) => onChange({ ...value, name: e.target.value })}
        error={errors.name}
        hint={
          known ? (
            <span className="inline-flex items-center gap-1">
              <UserCheck className="size-4 text-success" aria-hidden /> Existing customer: the name on record is used.
            </span>
          ) : undefined
        }
      />
      {known && Number(known.outstandingBalance) > 0 && (
        <Alert tone="warning" title={`${known.name} already owes`}>
          <span className="inline-flex flex-wrap items-center gap-1">
            <AlertTriangle className="sr-only" aria-hidden />
            <MoneyText value={known.outstandingBalance} className="font-semibold" /> on {formatNumber(known.openSaleCount)}{' '}
            unpaid {known.openSaleCount === 1 ? 'sale' : 'sales'}. Check before giving more credit.
          </span>
        </Alert>
      )}
      <TextField
        label="Due date"
        labelNote="optional"
        type="date"
        min={today}
        value={value.dueDate}
        onChange={(e) => onChange({ ...value, dueDate: e.target.value })}
        error={errors.dueDate}
      />
    </fieldset>
  );
}
