import { useEffect, useId, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { fetchProducts, productKeys, type Product } from '../products/api';

/** Product names are matched ignoring case and spacing, like the server does. */
export function normaliseName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * Product name with suggestions. Free text is allowed: a name that matches no
 * product creates one. Whenever the typed name matches an existing product
 * (picked from the list or typed in full), {@code onMatch} gets that product,
 * otherwise null.
 */
export function ProductNameField({
  label,
  value,
  error,
  onChange,
  onMatch,
  onPick,
  inputRef,
}: {
  label: string;
  value: string;
  error?: string;
  onChange: (value: string) => void;
  onMatch: (product: Product | null) => void;
  /** A suggestion was picked (prices can be copied from it). */
  onPick: (product: Product) => void;
  inputRef?: (element: HTMLInputElement | null) => void;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const search = useDebouncedValue(value.trim(), 250);
  const params = { search, categoryId: '', status: 'all' as const, stock: 'any' as const, page: 0, size: 8 };
  const matches = useQuery({
    queryKey: productKeys.list(params),
    queryFn: () => fetchProducts(params),
    enabled: search.length > 0,
    staleTime: 30_000,
  });

  const exact =
    search.length > 0 && matches.data
      ? (matches.data.content.find((p) => normaliseName(p.name) === normaliseName(search)) ?? null)
      : null;
  // Tell the parent when the match changes (not on every render).
  const status = search.length === 0 ? 'empty' : !matches.data ? 'loading' : exact ? `match:${exact.id}` : 'none';
  const latest = useRef({ exact, onMatch });
  latest.current = { exact, onMatch };
  useEffect(() => {
    if (status !== 'loading') {
      latest.current.onMatch(status.startsWith('match:') ? latest.current.exact : null);
    }
  }, [status]);

  const suggestions = matches.data?.content ?? [];
  const showList = open && search.length > 0 && suggestions.length > 0 && !(suggestions.length === 1 && exact);

  return (
    <div className="relative">
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-foreground">
        {label}
      </label>
      <input
        id={id}
        ref={inputRef}
        role="combobox"
        aria-expanded={showList}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        autoComplete="off"
        placeholder="Type to search or add a new product"
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            setOpen(false);
          }
        }}
        className={`block min-h-11 w-full rounded-lg border bg-card px-3 text-base sm:text-sm ${
          error ? 'border-danger-border' : 'border-input'
        }`}
      />
      {showList && (
        <ul
          id={`${id}-list`}
          role="listbox"
          className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border border-border bg-card py-1 shadow-lg"
        >
          {suggestions.map((p) => (
            <li key={p.id} role="option" aria-selected={exact?.id === p.id}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onChange(p.name);
                  onPick(p);
                  setOpen(false);
                }}
                className="block w-full px-3 py-2 text-left text-sm hover:bg-accent/60"
              >
                <span className="block text-foreground">{p.name}</span>
                <span className="block text-xs text-muted-foreground">
                  {p.sku} · {p.archived ? 'archived' : `${Number(p.stockQuantity)} ${p.unit} in stock`}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p id={`${id}-error`} className="mt-1.5 text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
