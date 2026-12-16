import { useRef, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '../../components/ui/States';
import { TextField } from '../../components/ui/TextField';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { ApiError } from '../../lib/api/http';
import { formatMoney, formatQuantity } from '../../lib/format';
import { randomId } from '../../lib/uuid';
import { useAuth } from '../auth/AuthContext';
import { allowsFractions } from '../products/units';
import {
  createSale,
  fetchSellableProducts,
  PAYMENT_LABELS,
  PAYMENT_METHODS,
  saleKeys,
  type PaymentMethod,
  type Sale,
  type SellableProduct,
} from './api';
import { addProduct, cartTotalCents, lineErrorsFromApi, lineTotalCents, quantityProblem, type CartLine } from './cart';
import { SaleReceipt } from './SaleReceipt';

const STOCK_TEXT: Record<SellableProduct['stockStatus'], string> = {
  IN_STOCK: 'text-slate-500',
  LOW: 'text-amber-700',
  OUT: 'text-red-600',
};

/**
 * The till: find products, build the cart, take payment. Prices and stock
 * come from the server; it charges the current price and refuses the sale
 * (saving nothing) if stock ran out or a price changed meanwhile.
 */
export function NewSalePage() {
  const { user } = useAuth();
  const currency = user?.currencyCode;
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search);
  const [lines, setLines] = useState<CartLine[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('CASH');
  const [notes, setNotes] = useState('');
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<{ tone: 'error' | 'warning'; message: string } | null>(null);
  const [completed, setCompleted] = useState<{ sale: Sale; alreadyRecorded: boolean } | null>(null);
  // One reference per sale: a retry after a lost response returns the same sale instead of a second one.
  const reference = useRef(randomId());
  const cartRef = useRef<HTMLDivElement>(null);

  const products = useQuery({
    queryKey: saleKeys.till(debouncedSearch, 0),
    queryFn: () => fetchSellableProducts(debouncedSearch),
    placeholderData: keepPreviousData,
  });

  const submit = useMutation({
    mutationFn: () =>
      createSale({
        paymentMethod,
        notes: notes.trim() || undefined,
        clientReference: reference.current,
        items: lines.map((l) => ({ productId: l.productId, quantity: l.quantity.trim(), expectedUnitPrice: l.unitPrice })),
      }),
    onSuccess: (result) => {
      setCompleted(result);
      void queryClient.invalidateQueries({ queryKey: saleKeys.all });
    },
    onError: async (error) => {
      const apiError = error instanceof ApiError ? error : null;
      if (!apiError || apiError.status === 0) {
        setProblem({
          tone: 'error',
          message: 'Could not reach the server, so the sale is not confirmed. Try again — it will never be recorded twice.',
        });
        return;
      }
      const errors = lineErrorsFromApi(lines, apiError.fieldErrors);
      setServerErrors(errors);
      if (Object.keys(errors).length > 0) {
        await refreshLines(Object.keys(errors));
      }
      if (apiError.code === 'PRICE_CHANGED') {
        setServerErrors({}); // the new prices are now in the cart; the warning explains
        setProblem({
          tone: 'warning',
          message: 'Some prices changed. The cart now shows the current prices — check the total, then complete the sale.',
        });
      } else {
        setProblem({ tone: 'error', message: apiError.message });
      }
    },
  });

  /** Re-reads price and stock of the given products from the server. */
  async function refreshLines(productIds: string[]) {
    const fresh = await Promise.all(
      lines
        .filter((l) => productIds.includes(l.productId))
        .map((l) =>
          fetchSellableProducts(l.sku, 0, 20)
            .then((result) => result.content.find((p) => p.id === l.productId))
            .catch(() => undefined),
        ),
    );
    setLines((current) =>
      current.map((line) => {
        const product = fresh.find((p) => p?.id === line.productId);
        return product
          ? { ...line, unitPrice: Number(product.sellingPrice), stock: Number(product.stockQuantity) }
          : line;
      }),
    );
  }

  function clearLineError(productId: string) {
    setServerErrors(({ [productId]: _removed, ...rest }) => rest);
    setProblem(null);
  }

  function add(product: SellableProduct) {
    setLines((current) => addProduct(current, product));
    clearLineError(product.id);
  }

  /**
   * Enter in the search box adds the product whose SKU matches exactly, or the
   * only result. Barcode scanners type the code and press Enter, so scanning
   * a SKU barcode adds the item straight away.
   */
  async function addFromSearch() {
    const text = search.trim();
    if (!text) {
      return;
    }
    const result = text === debouncedSearch && products.data ? products.data : await fetchSellableProducts(text).catch(() => null);
    const matches = result?.content ?? [];
    const exact = matches.find((p) => p.sku.toLowerCase() === text.toLowerCase());
    const pick = exact ?? (matches.length === 1 ? matches[0] : undefined);
    if (!pick) {
      return;
    }
    if (pick.stockStatus === 'OUT') {
      setProblem({ tone: 'warning', message: `${pick.name} is out of stock.` });
      return;
    }
    add(pick);
    setSearch('');
  }

  function setQuantity(productId: string, quantity: string) {
    setLines((current) => current.map((l) => (l.productId === productId ? { ...l, quantity } : l)));
    clearLineError(productId);
  }

  function remove(productId: string) {
    setLines((current) => current.filter((l) => l.productId !== productId));
    clearLineError(productId);
  }

  function startNewSale() {
    reference.current = randomId();
    setLines([]);
    setNotes('');
    setPaymentMethod('CASH');
    setServerErrors({});
    setProblem(null);
    setCompleted(null);
    setSearch('');
  }

  if (completed) {
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <div className="print:hidden">
          <Alert tone={completed.alreadyRecorded ? 'warning' : 'info'} title={completed.alreadyRecorded ? 'Already recorded' : 'Sale recorded'}>
            {completed.alreadyRecorded
              ? 'This sale had already been saved, so nothing new was recorded. This is the saved sale.'
              : 'The stock has been updated.'}
          </Alert>
        </div>
        <Card>
          <SaleReceipt sale={completed.sale} />
        </Card>
        <div className="flex gap-3 print:hidden">
          <Button fullWidth onClick={startNewSale}>
            New sale
          </Button>
          <Button variant="secondary" fullWidth onClick={() => window.print()}>
            Print receipt
          </Button>
        </div>
      </div>
    );
  }

  const totalCents = cartTotalCents(lines);
  const lineProblems = Object.fromEntries(lines.map((l) => [l.productId, quantityProblem(l)]));
  const canSubmit = lines.length > 0 && lines.every((l) => !lineProblems[l.productId]) && !submit.isPending;

  return (
    <div>
      <PageHeader title="New sale" description="Tap a product to add it. Prices are set by your administrator." />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <Card>
          {lines.length > 0 && (
            <button
              type="button"
              onClick={() => cartRef.current?.scrollIntoView({ behavior: 'smooth' })}
              className="mb-4 flex w-full items-center justify-between rounded-lg bg-brand-50 px-4 py-3 text-sm font-medium text-brand-800 lg:hidden"
            >
              <span>
                {lines.length} {lines.length === 1 ? 'item' : 'items'} in sale
              </span>
              <span className="tabular-nums">{formatMoney(totalCents / 100, currency)} · Review</span>
            </button>
          )}
          <TextField
            label="Find a product"
            type="search"
            placeholder="Name or SKU"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void addFromSearch();
              }
            }}
            autoComplete="off"
            hint="Press Enter (or scan a barcode) to add an exact SKU or the only match."
          />
          <div className="mt-4">
            {products.isPending && <LoadingState label="Loading products" />}
            {products.isError && <ErrorState error={products.error} onRetry={() => void products.refetch()} />}
            {products.isSuccess && products.data.content.length === 0 && (
              <EmptyState title={debouncedSearch ? 'No products match your search' : 'No products for sale yet'} />
            )}
            {products.isSuccess && products.data.content.length > 0 && (
              <ul className="divide-y divide-slate-100" aria-label="Products">
                {products.data.content.map((p) => {
                  const out = p.stockStatus === 'OUT';
                  const inCart = lines.find((l) => l.productId === p.id);
                  return (
                    <li key={p.id}>
                      <button
                        type="button"
                        disabled={out}
                        onClick={() => add(p)}
                        aria-label={`Add ${p.name}`}
                        className="flex w-full items-center justify-between gap-4 rounded-lg px-2 py-3 text-left hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <span className="min-w-0">
                          <span className="block truncate font-medium text-slate-900">{p.name}</span>
                          <span className={`block text-sm ${STOCK_TEXT[p.stockStatus]}`}>
                            {out ? 'Out of stock' : `${formatQuantity(p.stockQuantity, p.unit)} in stock`}
                            {inCart && <span className="text-brand-700"> · {formatQuantity(inCart.quantity, p.unit)} in sale</span>}
                          </span>
                        </span>
                        <span className="shrink-0 font-semibold tabular-nums text-slate-900">
                          {formatMoney(p.sellingPrice, currency)}
                          <span className="block text-right text-xs font-normal text-slate-500">per {p.unit}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            {products.isSuccess && products.data.totalElements > products.data.content.length && (
              <p className="pt-3 text-center text-sm text-slate-500">
                Showing {products.data.content.length} of {products.data.totalElements}. Search to find others.
              </p>
            )}
          </div>
        </Card>

        <div ref={cartRef} className="lg:sticky lg:top-6 lg:self-start">
          <Card title="This sale">
            {lines.length === 0 ? (
              <p className="text-sm text-slate-500">No items yet.</p>
            ) : (
              <ul className="divide-y divide-slate-100" aria-label="Items in this sale">
                {lines.map((line) => {
                  const error = serverErrors[line.productId] ?? lineProblems[line.productId];
                  return (
                    <li key={line.productId} className="py-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate font-medium text-slate-900">{line.name}</p>
                          <p className="text-xs text-slate-500">
                            {formatMoney(line.unitPrice, currency)} per {line.unit}
                          </p>
                        </div>
                        <p className="font-medium tabular-nums">{formatMoney(lineTotalCents(line) / 100, currency)}</p>
                      </div>
                      <div className="mt-2 flex items-center gap-2">
                        <label className="sr-only" htmlFor={`qty-${line.productId}`}>
                          Quantity of {line.name}
                        </label>
                        <input
                          id={`qty-${line.productId}`}
                          inputMode={allowsFractions(line.unit) ? 'decimal' : 'numeric'}
                          value={line.quantity}
                          onChange={(e) => setQuantity(line.productId, e.target.value)}
                          aria-invalid={error ? true : undefined}
                          className={`min-h-11 w-24 rounded-lg border px-3 text-base tabular-nums sm:text-sm ${
                            error ? 'border-red-400' : 'border-slate-300'
                          }`}
                        />
                        <span className="text-sm text-slate-500">{line.unit}</span>
                        <Button variant="ghost" className="ml-auto" onClick={() => remove(line.productId)} aria-label={`Remove ${line.name}`}>
                          Remove
                        </Button>
                      </div>
                      {error && <p className="mt-1 text-sm text-red-600">{error}</p>}
                    </li>
                  );
                })}
              </ul>
            )}

            <fieldset className="mt-5">
              <legend className="mb-2 text-sm font-medium text-slate-700">Payment</legend>
              <div className="grid grid-cols-2 gap-2">
                {PAYMENT_METHODS.map((method) => (
                  <label
                    key={method}
                    className={`flex min-h-11 cursor-pointer items-center justify-center rounded-lg border px-3 text-sm font-medium ${
                      paymentMethod === method
                        ? 'border-brand-700 bg-brand-50 text-brand-800'
                        : 'border-slate-300 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      value={method}
                      checked={paymentMethod === method}
                      onChange={() => setPaymentMethod(method)}
                      className="sr-only"
                    />
                    {PAYMENT_LABELS[method]}
                  </label>
                ))}
              </div>
            </fieldset>

            <TextField
              className="mt-4"
              label="Note (optional)"
              value={notes}
              maxLength={500}
              onChange={(e) => setNotes(e.target.value)}
            />

            <div className="mt-5 flex items-center justify-between border-t border-slate-200 pt-4">
              <span className="text-base font-semibold text-slate-900">Total</span>
              <span className="text-xl font-semibold tabular-nums text-slate-900" aria-label="Sale total">
                {formatMoney(totalCents / 100, currency)}
              </span>
            </div>

            {problem && (
              <div className="mt-4">
                <Alert tone={problem.tone}>{problem.message}</Alert>
              </div>
            )}

            <Button className="mt-4" fullWidth disabled={!canSubmit} loading={submit.isPending} onClick={() => submit.mutate()}>
              Complete sale
            </Button>
          </Card>
        </div>
      </div>
    </div>
  );
}
