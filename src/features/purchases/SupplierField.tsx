import { forwardRef, useId, type InputHTMLAttributes } from 'react';
import { useQuery } from '@tanstack/react-query';
import { TextField } from '../../components/ui/TextField';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { payableKeys, searchSuppliers } from '../payables/api';

/**
 * The supplier's name, with the business's known suppliers suggested as you
 * type (any name can still be entered: a new one is added on save).
 */
export const SupplierField = forwardRef<
  HTMLInputElement,
  InputHTMLAttributes<HTMLInputElement> & { label: string; labelNote?: string; error?: string; value: string; hint?: string }
>(function SupplierField({ value, ...rest }, ref) {
  const listId = useId();
  const search = useDebouncedValue(value.trim(), 250);
  const suggestions = useQuery({
    queryKey: payableKeys.supplierSearch(search),
    queryFn: () => searchSuppliers(search),
    staleTime: 60_000,
  });
  return (
    <>
      <TextField ref={ref} list={listId} autoComplete="off" value={value} {...rest} />
      <datalist id={listId}>
        {suggestions.data?.map((s) => (
          <option key={s.id} value={s.name}>
            {s.phone ?? ''}
          </option>
        ))}
      </datalist>
    </>
  );
});
