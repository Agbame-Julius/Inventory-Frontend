import { forwardRef, useState, type ReactNode, type SelectHTMLAttributes } from 'react';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { SelectField, TextAreaField } from '../../components/ui/TextField';
import { ApiError } from '../../lib/api/http';
import { cn } from '../../lib/cn';
import { PAYMENT_ACCOUNTS, PAYMENT_ACCOUNT_LABELS } from './api';

/** Cash, Mobile money, Bank/Card or Other. */
export const AccountSelect = forwardRef<
  HTMLSelectElement,
  SelectHTMLAttributes<HTMLSelectElement> & { label?: string; error?: string; hint?: string }
>(function AccountSelect({ label = 'Account', error, hint, ...rest }, ref) {
  return (
    <SelectField ref={ref} label={label} error={error} hint={hint} {...rest}>
      {PAYMENT_ACCOUNTS.map((account) => (
        <option key={account} value={account}>
          {PAYMENT_ACCOUNT_LABELS[account]}
        </option>
      ))}
    </SelectField>
  );
});

/**
 * Asks why an entry is being voided and voids it. Voided entries stay on
 * record and come off the books on the day they are voided.
 */
export function VoidEntryDialog({
  open,
  title,
  description,
  confirmLabel,
  onVoid,
  onDone,
  onClose,
}: {
  open: boolean;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  onVoid: (reason: string) => Promise<unknown>;
  onDone: () => void;
  onClose: () => void;
}) {
  const [reason, setReason] = useState('');
  const [touched, setTouched] = useState(false);
  const mutation = useMutation({
    mutationFn: () => onVoid(reason.trim()),
    onSuccess: () => {
      toast.success('Voided');
      setReason('');
      setTouched(false);
      onDone();
      onClose();
    },
  });
  const missing = reason.trim() === '';
  const error = mutation.error instanceof ApiError ? mutation.error.message : mutation.error ? 'Could not void it. Try again.' : null;
  return (
    <Modal open={open} onClose={onClose} busy={mutation.isPending} title={title} description={description}>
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
          id="void-entry-reason"
          label="Reason"
          rows={3}
          maxLength={500}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="e.g. Entered twice"
          error={touched && missing ? 'Say why it is being voided' : undefined}
        />
        {error && <Alert>{error}</Alert>}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={mutation.isPending}>
            Keep it
          </Button>
          <Button type="submit" variant="danger" loading={mutation.isPending}>
            {confirmLabel}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

/** Field errors from an API error, keyed by field. */
export function fieldErrorsOf(error: unknown): Record<string, string> {
  return error instanceof ApiError ? error.fieldErrors : {};
}

/** A general message for an API error whose fields aren't all shown on the form. */
export function generalErrorOf(error: unknown, shown: string[]): string | null {
  if (!error) {
    return null;
  }
  if (!(error instanceof ApiError)) {
    return 'Could not save. Try again.';
  }
  const fields = Object.keys(error.fieldErrors);
  return fields.length === 0 || fields.some((f) => !shown.includes(f)) ? error.message : null;
}

/** Formats a ratio value for its unit; "N/A" when null. */
export function formatRatio(value: number | null | undefined, unit: string, currency?: string): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return 'N/A';
  }
  switch (unit) {
    case 'PERCENT':
      return `${(value * 100).toFixed(1)}%`;
    case 'DAYS':
      return `${Math.round(value)} days`;
    case 'TIMES':
      return `${value.toFixed(2)}×`;
    case 'MONEY':
      try {
        return new Intl.NumberFormat(undefined, { style: 'currency', currency: currency ?? 'USD', maximumFractionDigits: 0 }).format(value);
      } catch {
        return `${currency ?? ''} ${value.toFixed(0)}`;
      }
    default:
      return value.toFixed(2);
  }
}

/** Fraction as a percentage with one decimal; "—" when null. */
export function percent(value: number | null | undefined): string {
  return value === null || value === undefined ? '—' : `${(value * 100).toFixed(1)}%`;
}

/** Change between two amounts as a fraction of the earlier one; null when it can't be computed. */
export function changeOf(current: number, previous: number | null | undefined): number | null {
  if (previous === null || previous === undefined || previous === 0) {
    return null;
  }
  return (current - previous) / Math.abs(previous);
}

/** The header block printed and exported on statements. */
export function StatementHeader({ business, title, subtitle, currency }: { business?: string; title: string; subtitle: string; currency?: string }) {
  return (
    <div className="hidden print:block">
      <p className="text-sm text-muted-foreground">{business}</p>
      <h1 className="text-xl font-semibold">{title}</h1>
      <p className="text-sm">
        {subtitle}
        {currency ? ` · Amounts in ${currency}` : ''}
      </p>
    </div>
  );
}

export function SectionHeading({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p className={cn('text-xs font-semibold uppercase tracking-wider text-muted-foreground', className)}>{children}</p>
  );
}
