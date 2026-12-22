import { useId, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { fetchProduct, fetchProducts, productKeys } from '../products/api';

/**
 * "Contains product" filter: type to search all products (archived too, since
 * old sales may include them), pick one, clear it.
 */
export function ProductFilterField({ value, onChange }: { value: string; onChange: (productId: string) => void }) {
  const id = useId();
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const search = useDebouncedValue(text.trim(), 250);

  const selected = useQuery({
    queryKey: productKeys.detail(value),
    queryFn: () => fetchProduct(value),
    enabled: Boolean(value),
  });
  const params = { search, categoryId: '', status: 'all' as const, stock: 'any' as const, page: 0, size: 8 };
  const matches = useQuery({
    queryKey: productKeys.list(params),
    queryFn: () => fetchProducts(params),
    enabled: open && search.length > 0,
  });

  if (value) {
    return (
      <div>
        <span className="mb-1.5 block text-sm font-medium text-foreground">Product</span>
        <div className="flex min-h-11 items-center justify-between gap-2 rounded-lg border border-input bg-muted/60 px-3 text-sm">
          <span className="truncate text-foreground">{selected.data?.name ?? 'Loading…'}</span>
          <button
            type="button"
            onClick={() => onChange('')}
            className="shrink-0 font-medium text-primary hover:underline"
            aria-label="Clear product filter"
          >
            Clear
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative">
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-foreground">
        Product
      </label>
      <input
        id={id}
        type="search"
        role="combobox"
        aria-expanded={open && Boolean(matches.data?.content.length)}
        aria-controls={`${id}-list`}
        autoComplete="off"
        placeholder="Any product"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        className="block min-h-11 w-full rounded-lg border border-input bg-card px-3 text-base sm:text-sm"
      />
      {open && search && matches.data && (
        <ul
          id={`${id}-list`}
          role="listbox"
          className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border border-border bg-card py-1 shadow-lg"
        >
          {matches.data.content.length === 0 && <li className="px-3 py-2 text-sm text-muted-foreground">No products match</li>}
          {matches.data.content.map((p) => (
            <li key={p.id} role="option" aria-selected={false}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onChange(p.id);
                  setText('');
                  setOpen(false);
                }}
                className="block w-full px-3 py-2 text-left text-sm hover:bg-accent/60"
              >
                <span className="block text-foreground">{p.name}</span>
                <span className="block text-xs text-muted-foreground">
                  {p.sku}
                  {p.archived ? ' · archived' : ''}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
