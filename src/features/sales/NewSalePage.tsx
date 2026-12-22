import { useRef, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Banknote, CreditCard, HandCoins, Minus, MoreHorizontal, Plus, Printer, ScanLine, Search, Smartphone, Trash2, type LucideIcon } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { MoneyText } from '../../components/ui/MoneyText';
import { SkeletonRows } from '../../components/ui/Skeleton';
import { EmptyState, ErrorState, PageHeader } from '../../components/ui/States';
import { TextField } from '../../components/ui/TextField';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { ApiError } from '../../lib/api/http';
import { cn } from '../../lib/cn';
import { todayIn } from '../../lib/dates';
import { formatQuantity } from '../../lib/format';
import { randomId } from '../../lib/uuid';
import { useAuth } from '../auth/AuthContext';
import { debtorKeys } from '../debtors/api';
import { allowsFractions } from '../products/units';
import { CreditCustomerFields, phoneLooksValid, type CreditCustomer } from './CreditCustomerFields';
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

const PAYMENT_ICONS: Record<PaymentMethod, LucideIcon> = {
  CASH: Banknote,
  MOBILE_MONEY: Smartphone,
  CARD: CreditCard,
  OTHER: MoreHorizontal,
  CREDIT: HandCoins,
};

const NO_CUSTOMER: CreditCustomer = { name: '', phone: '', dueDate: '' };

const STOCK_TEXT: Record<SellableProduct['stockStatus'], string> = {
  IN_STOCK: 'text-muted-foreground',
  LOW: 'text-warning',
  OUT: 'text-danger',
};

/**
 * The till: find products, build the cart, take payment. Prices and stock
 * come from the server; it charges the current price and refuses the sale
 * (saving nothing) if stock ran out or a price changed meanwhile.
 *
 * Phones first: big touch targets, quantity steppers and a total bar fixed
 * at the bottom with "Complete sale". A credit sale needs the customer's
 * name and phone; the stock is taken now, the customer pays later.
 */
export function NewSalePage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const today = todayIn(user?.tenantTimezone);
  const seller = user?.role === 'SALES_PERSON';

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search);
  const [lines, setLines] = useState<CartLine[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('CASH');
  const [notes, setNotes] = useState('');
  const [customer, setCustomer] = useState<CreditCustomer>(NO_CUSTOMER);
  const [showCreditErrors, setShowCreditErrors] = useState(false);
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
        ...(paymentMethod === 'CREDIT'
          ? {
              customer: { name: customer.name.trim(), phone: customer.phone.trim() },
              dueDate: customer.dueDate || undefined,
            }
          : {}),
        items: lines.map((l) => ({ productId: l.productId, quantity: l.quantity.trim(), expectedUnitPrice: l.unitPrice })),
      }),
    onSuccess: (result) => {
      setCompleted(result);
      void queryClient.invalidateQueries({ queryKey: saleKeys.all });
      void queryClient.invalidateQueries({ queryKey: debtorKeys.all });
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
      if (apiError.fieldErrors['customer.name'] || apiError.fieldErrors['customer.phone'] || apiError.fieldErrors.dueDate) {
        setShowCreditErrors(true);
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
    setCustomer(NO_CUSTOMER);
    setShowCreditErrors(false);
    setServerErrors({});
    setProblem(null);
    setCompleted(null);
    setSearch('');
  }

  if (completed) {
    const onCredit = completed.sale.paymentMethod === 'CREDIT';
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <div className="print:hidden">
          <Alert
            tone={completed.alreadyRecorded ? 'warning' : 'success'}
            title={completed.alreadyRecorded ? 'Already recorded' : onCredit ? 'Credit sale recorded' : 'Sale recorded'}
          >
            {completed.alreadyRecorded
              ? 'This sale had already been saved, so nothing new was recorded. This is the saved sale.'
              : onCredit
                ? 'The stock has been updated. The balance now shows on the Debtors page.'
                : 'The stock has been updated.'}
          </Alert>
        </div>
        <Card className="print:border-0 print:shadow-none">
          <SaleReceipt sale={completed.sale} />
        </Card>
        <div className="flex gap-3 print:hidden">
          <Button fullWidth size="lg" onClick={startNewSale}>
            New sale
          </Button>
          <Button variant="secondary" size="lg" fullWidth onClick={() => window.print()}>
            <Printer aria-hidden />
            Print receipt
          </Button>
        </div>
      </div>
    );
  }

  const totalCents = cartTotalCents(lines);
  const lineProblems = Object.fromEntries(lines.map((l) => [l.productId, quantityProblem(l)]));
  const credit = paymentMethod === 'CREDIT';
  const creditErrors: Partial<Record<'name' | 'phone' | 'dueDate', string>> = {};
  if (credit) {
    if (!customer.name.trim()) {
      creditErrors.name = "Enter the customer's name";
    }
    if (!customer.phone.trim()) {
      creditErrors.phone = "Enter the customer's phone number";
    } else if (!phoneLooksValid(customer.phone)) {
      creditErrors.phone = 'Enter a valid phone number';
    }
    if (customer.dueDate && customer.dueDate < today) {
      creditErrors.dueDate = "The due date can't be in the past";
    }
  }
  const creditReady = Object.keys(creditErrors).length === 0;
  const linesReady = lines.length > 0 && lines.every((l) => !lineProblems[l.productId]);
  const canSubmit = linesReady && !submit.isPending;
  const itemCount = lines.length;

  function complete() {
    if (!creditReady) {
      setShowCreditErrors(true);
      return;
    }
    submit.mutate();
  }

  function step(line: CartLine, delta: number) {
    const current = Number(line.quantity);
    const base = Number.isFinite(current) ? current : 0;
    const next = Math.max(allowsFractions(line.unit) ? 0.5 : 1, Number((base + delta).toFixed(3)));
    setQuantity(line.productId, String(next));
  }

  return (
    <div className={cn(lines.length > 0 && 'pb-24 lg:pb-0')}>
      <PageHeader title="New sale" description="Tap a product to add it. Prices are set by your administrator." />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_26rem]">
        <Card>
          <TextField
            label="Find a product"
            type="search"
            placeholder="Name or SKU"
            leading={<Search aria-hidden />}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void addFromSearch();
              }
            }}
            autoComplete="off"
            hint={
              <span className="inline-flex items-center gap-1">
                <ScanLine className="size-4" aria-hidden /> Press Enter (or scan a barcode) to add an exact SKU or the only match.
              </span>
            }
          />
          <div className="mt-4">
            {products.isPending && <SkeletonRows rows={6} label="Loading products" />}
            {products.isError && <ErrorState error={products.error} onRetry={() => void products.refetch()} compact />}
            {products.isSuccess && products.data.content.length === 0 && (
              <EmptyState
                icon={Search}
                title={debouncedSearch ? 'No products match your search' : 'No products for sale yet'}
              />
            )}
            {products.isSuccess && products.data.content.length > 0 && (
              <ul className="-mx-2 divide-y divide-border" aria-label="Products">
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
                        className="flex min-h-16 w-full items-center justify-between gap-3 rounded-lg px-2 py-3 text-left transition-colors hover:bg-accent/60 active:bg-accent disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <span className="min-w-0">
                          <span className="block truncate font-medium text-foreground">{p.name}</span>
                          <span className={`block text-sm ${STOCK_TEXT[p.stockStatus]}`}>
                            {out ? 'Out of stock' : `${formatQuantity(p.stockQuantity, p.unit)} in stock`}
                            {inCart && <span className="font-medium text-primary"> · {formatQuantity(inCart.quantity, p.unit)} in sale</span>}
                          </span>
                        </span>
                        <span className="flex shrink-0 items-center gap-3">
                          <span className="text-right font-semibold text-foreground">
                            <MoneyText value={p.sellingPrice} />
                            <span className="block text-xs font-normal text-muted-foreground">per {p.unit}</span>
                          </span>
                          <span
                            aria-hidden
                            className={cn(
                              'flex size-10 items-center justify-center rounded-full',
                              inCart ? 'bg-primary text-primary-foreground' : 'bg-primary-soft text-primary-soft-foreground',
                            )}
                          >
                            <Plus className="size-5" />
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            {products.isSuccess && products.data.totalElements > products.data.content.length && (
              <p className="pt-3 text-center text-sm text-muted-foreground">
                Showing {products.data.content.length} of {products.data.totalElements}. Search to find others.
              </p>
            )}
          </div>
        </Card>

        <div ref={cartRef} className="lg:sticky lg:top-20 lg:self-start">
          <Card title="This sale" description={itemCount > 0 ? `${itemCount} ${itemCount === 1 ? 'item' : 'items'}` : undefined}>
            {lines.length === 0 ? (
              <p className="text-sm text-muted-foreground">No items yet. Tap a product to add it.</p>
            ) : (
              <ul className="divide-y divide-border" aria-label="Items in this sale">
                {lines.map((line) => {
                  const error = serverErrors[line.productId] ?? lineProblems[line.productId];
                  return (
                    <li key={line.productId} className="py-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate font-medium text-foreground">{line.name}</p>
                          <p className="text-xs text-muted-foreground">
                            <MoneyText value={line.unitPrice} /> per {line.unit}
                          </p>
                        </div>
                        <MoneyText value={lineTotalCents(line) / 100} className="font-medium" />
                      </div>
                      <div className="mt-2 flex items-center gap-2">
                        <div className="flex items-center rounded-lg border border-input">
                          <button
                            type="button"
                            onClick={() => step(line, -1)}
                            aria-label={`One less ${line.name}`}
                            className="flex size-11 items-center justify-center rounded-l-lg text-foreground hover:bg-accent"
                          >
                            <Minus className="size-4" aria-hidden />
                          </button>
                          <label className="sr-only" htmlFor={`qty-${line.productId}`}>
                            Quantity of {line.name}
                          </label>
                          <input
                            id={`qty-${line.productId}`}
                            inputMode={allowsFractions(line.unit) ? 'decimal' : 'numeric'}
                            value={line.quantity}
                            onChange={(e) => setQuantity(line.productId, e.target.value)}
                            aria-invalid={error ? true : undefined}
                            className={cn(
                              'h-11 w-16 border-x bg-transparent text-center text-base tabular-nums focus:outline-2 focus:outline-ring sm:text-sm',
                              error ? 'border-danger text-danger' : 'border-input',
                            )}
                          />
                          <button
                            type="button"
                            onClick={() => step(line, 1)}
                            aria-label={`One more ${line.name}`}
                            className="flex size-11 items-center justify-center rounded-r-lg text-foreground hover:bg-accent"
                          >
                            <Plus className="size-4" aria-hidden />
                          </button>
                        </div>
                        <span className="text-sm text-muted-foreground">{line.unit}</span>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="ml-auto text-muted-foreground hover:text-danger"
                          onClick={() => remove(line.productId)}
                          aria-label={`Remove ${line.name}`}
                        >
                          <Trash2 aria-hidden />
                        </Button>
                      </div>
                      {error && <p className="mt-1 text-sm text-danger">{error}</p>}
                    </li>
                  );
                })}
              </ul>
            )}

            <fieldset className="mt-5">
              <legend className="mb-2 text-sm font-medium text-foreground">Payment</legend>
              <div className="grid grid-cols-3 gap-2">
                {PAYMENT_METHODS.map((method) => {
                  const Icon = PAYMENT_ICONS[method];
                  return (
                    <label
                      key={method}
                      className={cn(
                        'flex min-h-14 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border px-2 text-center text-xs font-medium transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring',
                        paymentMethod === method
                          ? 'border-primary bg-primary-soft text-primary-soft-foreground'
                          : 'border-input text-foreground hover:bg-accent/60',
                      )}
                    >
                      <input
                        type="radio"
                        name="paymentMethod"
                        value={method}
                        checked={paymentMethod === method}
                        onChange={() => setPaymentMethod(method)}
                        className="sr-only"
                      />
                      <Icon className="size-5" aria-hidden />
                      {PAYMENT_LABELS[method]}
                    </label>
                  );
                })}
              </div>
            </fieldset>

            {credit && (
              <div className="mt-4">
                <CreditCustomerFields
                  value={customer}
                  onChange={setCustomer}
                  today={today}
                  errors={showCreditErrors ? creditErrors : {}}
                />
              </div>
            )}

            <TextField
              className="mt-4"
              label="Note"
              labelNote="optional"
              value={notes}
              maxLength={500}
              onChange={(e) => setNotes(e.target.value)}
            />

            {problem && (
              <div className="mt-4">
                <Alert tone={problem.tone}>{problem.message}</Alert>
              </div>
            )}

            {/* Phones: fixed above the bottom bar. Large screens: the end of this card. */}
            <div
              className={cn(
                'z-20 border-t border-border bg-card/95 px-4 py-3 backdrop-blur',
                'fixed inset-x-0 lg:static lg:mt-5 lg:bg-transparent lg:px-0 lg:pb-0 lg:pt-4 lg:backdrop-blur-none',
                seller ? 'bottom-[calc(3.5rem+env(safe-area-inset-bottom))] md:bottom-0' : 'bottom-0 pb-[calc(0.75rem+env(safe-area-inset-bottom))]',
                lines.length === 0 && 'hidden lg:block',
              )}
            >
              <div className="mx-auto flex max-w-3xl items-center gap-3 lg:block">
                <div className="flex flex-1 items-baseline justify-between gap-2 lg:mb-3">
                  <span className="text-sm text-muted-foreground lg:text-base lg:font-semibold lg:text-foreground">
                    {credit ? 'Total on credit' : 'Total'}
                  </span>
                  <span className="text-xl font-semibold tabular-nums text-foreground" aria-label="Sale total">
                    <MoneyText value={totalCents / 100} />
                  </span>
                </div>
                <Button size="lg" className="shrink-0 lg:w-full" disabled={!canSubmit} loading={submit.isPending} onClick={complete}>
                  Complete sale
                </Button>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
