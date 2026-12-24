import { useEffect, useState } from 'react';
import { useFieldArray, useForm, type FieldPath } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { z } from 'zod';
import { Alert } from '../../components/ui/Alert';
import { Badge } from '../../components/ui/Badge';
import { Banknote, HandCoins, Plus, Tags, Trash2 } from 'lucide-react';
import { CreatableCombobox } from '../../components/ui/CreatableCombobox';
import { CategoriesDialog } from '../products/CategoriesDialog';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { MoneyText } from '../../components/ui/MoneyText';
import { PageHeader } from '../../components/ui/States';
import { SelectField, TextAreaField, TextField } from '../../components/ui/TextField';
import { cn } from '../../lib/cn';
import { ApiError } from '../../lib/api/http';
import { todayIn } from '../../lib/dates';
import { formatDate, formatMoney, formatQuantity } from '../../lib/format';
import { useAuth } from '../auth/AuthContext';
import { fetchCategories, productKeys, inventoryKeys, type Product } from '../products/api';
import { UNITS, allowsFractions, isValidQuantity } from '../products/units';
import { DEBT_PAYMENT_LABELS, DEBT_PAYMENT_METHODS, type DebtPaymentMethod } from '../credit/api';
import { payableKeys } from '../payables/api';
import { PAYMENT_ACCOUNTS, accountForMethod, accountingKeys, fetchOpeningBalances, type PaymentAccount } from '../accounting/api';
import { AccountSelect } from '../accounting/shared';
import { createPurchase, purchaseKeys, type PurchaseInput } from './api';
import { normaliseName, ProductNameField } from './ProductNameField';
import { SupplierField } from './SupplierField';

const MONEY = /^\d{1,10}(\.\d{1,2})?$/;

const lineSchema = z.object({
  productName: z.string().trim().min(1, 'Enter the product name').max(200, 'At most 200 characters'),
  quantity: z.string().trim().min(1, 'Enter the quantity'),
  unitCost: z.string().trim().min(1, 'Enter the cost price').regex(MONEY, 'Use a number with at most 2 decimals'),
  sellingPrice: z.string().trim().min(1, 'Enter the selling price').regex(MONEY, 'Use a number with at most 2 decimals'),
  lowStockThreshold: z.string().trim().min(1, 'Enter the low-stock level'),
  // The category by name: created if new, '' for none (every line)
  categoryName: z.string().max(100, 'At most 100 characters'),
  // For a new product only
  unit: z.enum(UNITS),
  sku: z.string().trim().max(64, 'At most 64 characters'),
  // The existing product the name matches ('' for a new one)
  existingId: z.string(),
  existingUnit: z.string(),
  existingArchived: z.boolean(),
});

function makeSchema(today: string) {
  return z
    .object({
      invoiceNumber: z.string().trim().min(1, 'Enter the invoice number').max(60, 'At most 60 characters'),
      purchaseDate: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose the invoice date')
        .refine((date) => date <= today, "The purchase date can't be in the future"),
      supplierName: z.string().trim().max(200, 'At most 200 characters'),
      supplierPhone: z.string().trim().max(30, 'At most 30 characters'),
      notes: z.string().max(1000, 'At most 1000 characters'),
      paymentType: z.enum(['PAID', 'CREDIT']),
      amountPaidNow: z
        .string()
        .trim()
        .refine((v) => v === '' || MONEY.test(v), 'Use a number with at most 2 decimals'),
      paidNowMethod: z.enum(DEBT_PAYMENT_METHODS as [DebtPaymentMethod, ...DebtPaymentMethod[]]),
      paymentAccount: z.enum(PAYMENT_ACCOUNTS as [PaymentAccount, ...PaymentAccount[]]),
      openingStock: z.boolean(),
      dueDate: z.string(),
      lines: z.array(lineSchema).min(1, 'Add at least one product'),
    })
    .superRefine((values, ctx) => {
      if (values.paymentType === 'CREDIT' && !values.openingStock) {
        if (!values.supplierName.trim()) {
          ctx.addIssue({ code: 'custom', path: ['supplierName'], message: 'Enter the supplier: a purchase on credit must name who is owed' });
        }
        const total = values.lines.reduce((sum, l) => sum + roundCents((Number(l.quantity) || 0) * (Number(l.unitCost) || 0)), 0);
        if (values.amountPaidNow && Number(values.amountPaidNow) > total + 1e-9) {
          ctx.addIssue({ code: 'custom', path: ['amountPaidNow'], message: `Can't be more than the purchase total (${total.toFixed(2)})` });
        }
        if (values.dueDate && values.purchaseDate && values.dueDate < values.purchaseDate) {
          ctx.addIssue({ code: 'custom', path: ['dueDate'], message: "The due date can't be before the purchase date" });
        }
      }
      if (values.supplierPhone && values.supplierPhone.replace(/\D/g, '').length < 7) {
        ctx.addIssue({ code: 'custom', path: ['supplierPhone'], message: 'Enter a valid phone number' });
      }
      const seen = new Map<string, number>();
      values.lines.forEach((line, index) => {
        const issue = (field: string, message: string) =>
          ctx.addIssue({ code: 'custom', path: ['lines', index, field], message });
        const key = normaliseName(line.productName);
        const earlier = seen.get(key);
        if (key && earlier !== undefined) {
          issue('productName', `This product is already on line ${earlier + 1}`);
        } else if (key) {
          seen.set(key, index);
        }
        if (line.existingArchived) {
          issue('productName', 'This product is archived. Restore it before buying it again.');
        }
        const unit = line.existingId ? line.existingUnit : line.unit;
        const hint = allowsFractions(unit) ? 'up to 3 decimals' : `a whole number for ${unit}`;
        if (line.quantity && (!isValidQuantity(unit, line.quantity) || Number(line.quantity) <= 0)) {
          issue('quantity', `Use ${hint}, more than 0`);
        }
        if (line.lowStockThreshold && (!isValidQuantity(unit, line.lowStockThreshold) || line.lowStockThreshold.startsWith('-'))) {
          issue('lowStockThreshold', `Use ${hint}, 0 or more`);
        }
        if (!line.existingId && line.sku && !/^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(line.sku)) {
          issue('sku', 'Use letters, digits and - . _ / only');
        }
      });
    });
}

/** Rounds like the database does per line (line_cost = round(quantity x cost, 2)). */
function roundCents(value: number): number {
  return Math.round(value * 100) / 100;
}

type FormValues = z.infer<ReturnType<typeof makeSchema>>;
type LineValues = FormValues['lines'][number];

const emptyLine = (productName = ''): LineValues => ({
  productName,
  quantity: '',
  unitCost: '',
  sellingPrice: '',
  lowStockThreshold: '',
  unit: 'pcs',
  categoryName: '',
  sku: '',
  existingId: '',
  existingUnit: '',
  existingArchived: false,
});

/** API field names ("lines[2].quantity") to form paths ("lines.2.quantity"). */
function formPath(field: string): FieldPath<FormValues> | null {
  const line = /^lines\[(\d+)]\.(\w+)$/.exec(field);
  if (line) {
    return `lines.${Number(line[1])}.${line[2]}` as FieldPath<FormValues>;
  }
  return [
    'invoiceNumber',
    'purchaseDate',
    'supplierName',
    'supplierPhone',
    'notes',
    'amountPaidNow',
    'dueDate',
    'openingStock',
    'lines',
  ].includes(field)
    ? (field as FieldPath<FormValues>)
    : null;
}

/**
 * Record a supplier invoice. Each line restocks the product with that name
 * (prices and low-stock level are replaced by the ones entered) or creates a
 * new product. Everything is saved together, or nothing.
 *
 * Paid now, or on credit: stock and prices change at once either way; on
 * credit the supplier is owed the total (less anything paid with the
 * invoice) and it shows on the Payables page.
 */
export function NewPurchasePage() {
  const { user } = useAuth();
  const currency = user?.currencyCode;
  const today = todayIn(user?.tenantTimezone);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [params] = useSearchParams();
  const [schema] = useState(() => makeSchema(today));
  const categories = useQuery({ queryKey: productKeys.categories, queryFn: fetchCategories });
  const categoryNames = (categories.data ?? []).map((c) => c.name);
  const [categoriesOpen, setCategoriesOpen] = useState(false);

  const {
    register,
    control,
    handleSubmit,
    setError,
    setValue,
    getValues,
    watch,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      invoiceNumber: '',
      purchaseDate: today,
      supplierName: '',
      supplierPhone: '',
      notes: '',
      paymentType: 'PAID',
      amountPaidNow: '',
      paidNowMethod: 'CASH',
      paymentAccount: 'CASH',
      openingStock: params.get('opening') === '1',
      dueDate: '',
      lines: [emptyLine(params.get('product') ?? '')],
    },
  });
  const { fields, append, remove } = useFieldArray({ control, name: 'lines' });
  const lines = watch('lines');
  const paymentType = watch('paymentType');
  const amountPaidNow = watch('amountPaidNow');
  const purchaseDate = watch('purchaseDate');
  const openingStock = watch('openingStock');
  const opening = useQuery({ queryKey: accountingKeys.opening, queryFn: fetchOpeningBalances });
  const startDate = opening.data?.configured ? opening.data.startDate : undefined;
  // Opening stock is dated the accounting start date.
  useEffect(() => {
    if (openingStock && startDate) {
      setValue('purchaseDate', startDate);
      setValue('paymentType', 'PAID');
    }
  }, [openingStock, startDate, setValue]);

  const totals = lines.reduce(
    (sum, line) => {
      const quantity = Number(line.quantity) || 0;
      return {
        cost: sum.cost + roundCents(quantity * (Number(line.unitCost) || 0)),
        selling: sum.selling + quantity * (Number(line.sellingPrice) || 0),
      };
    },
    { cost: 0, selling: 0 },
  );

  const save = useMutation({
    mutationFn: (values: FormValues) => {
      const input: PurchaseInput = {
        invoiceNumber: values.invoiceNumber,
        purchaseDate: values.purchaseDate,
        supplierName: values.supplierName || undefined,
        supplierPhone: values.supplierPhone || undefined,
        notes: values.notes.trim() || undefined,
        paymentType: values.openingStock ? 'PAID' : values.paymentType,
        openingStock: values.openingStock || undefined,
        ...(values.openingStock
          ? {}
          : values.paymentType === 'CREDIT'
            ? {
                amountPaidNow: values.amountPaidNow || undefined,
                paidNowMethod: values.amountPaidNow ? values.paidNowMethod : undefined,
                paymentAccount: values.amountPaidNow ? values.paymentAccount : undefined,
                dueDate: values.dueDate || undefined,
              }
            : { paymentAccount: values.paymentAccount }),
        lines: values.lines.map((line) => ({
          productName: line.productName,
          quantity: line.quantity,
          unitCost: line.unitCost,
          sellingPrice: line.sellingPrice,
          lowStockThreshold: line.lowStockThreshold,
          categoryName: line.categoryName.trim(),
          ...(line.existingId ? {} : { unit: line.unit, sku: line.sku || undefined }),
        })),
      };
      return createPurchase(input);
    },
    onSuccess: (purchase) => {
      queryClient.setQueryData(purchaseKeys.detail(purchase.id), purchase);
      void queryClient.invalidateQueries({ queryKey: purchaseKeys.all });
      void queryClient.invalidateQueries({ queryKey: productKeys.all });
      void queryClient.invalidateQueries({ queryKey: inventoryKeys.all });
      void queryClient.invalidateQueries({ queryKey: payableKeys.all });
      void queryClient.invalidateQueries({ queryKey: productKeys.categories });
      void queryClient.invalidateQueries({ queryKey: accountingKeys.all });
      const created = purchase.items.filter((item) => item.createdProduct).length;
      toast.success(
        `Invoice ${purchase.invoiceNumber} recorded: ${purchase.lineCount} product${purchase.lineCount === 1 ? '' : 's'}` +
          (created > 0 ? `, ${created} new` : ''),
      );
      navigate(`/purchases/${purchase.id}`);
    },
    onError: (error) => {
      if (error instanceof ApiError) {
        Object.entries(error.fieldErrors).forEach(([field, message]) => {
          const path = formPath(field);
          if (path) {
            setError(path, { message });
          }
        });
      }
    },
  });

  // A message for problems the form can't show next to a field
  const saveError = save.error instanceof ApiError ? save.error : null;
  const fieldsShown = saveError ? Object.keys(saveError.fieldErrors).filter((field) => formPath(field) !== null) : [];
  const generalError = !save.error
    ? null
    : !saveError
      ? 'The purchase could not be saved. Try again.'
      : fieldsShown.length < Object.keys(saveError.fieldErrors).length || fieldsShown.length === 0
        ? saveError.message
        : null;

  const match = (index: number, product: Product | null) => {
    const current = getValues(`lines.${index}`);
    if ((product?.id ?? '') === current.existingId) {
      return;
    }
    setValue(`lines.${index}.existingId`, product?.id ?? '');
    setValue(`lines.${index}.existingUnit`, product?.unit ?? '');
    setValue(`lines.${index}.existingArchived`, product?.archived ?? false);
    // An existing product starts in its current category; changing it moves the product.
    if (product) {
      setValue(`lines.${index}.categoryName`, product.categoryName ?? '');
    } else if (current.existingId) {
      setValue(`lines.${index}.categoryName`, '');
    }
  };
  const pick = (index: number, product: Product) => {
    match(index, product);
    // Start from the current prices and level; the admin changes what the invoice says.
    setValue(`lines.${index}.unitCost`, Number(product.costPrice).toFixed(2));
    setValue(`lines.${index}.sellingPrice`, Number(product.sellingPrice).toFixed(2));
    setValue(`lines.${index}.lowStockThreshold`, String(Number(product.lowStockThreshold)));
  };

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        back={{ to: '/purchases', label: 'Purchases' }}
        title="New purchase"
        description="Enter the supplier's invoice. Existing products are restocked and get the prices you enter; new names become new products."
      />

      <form onSubmit={handleSubmit((values) => save.mutate(values))} noValidate className="space-y-6">
        <Card title="Invoice">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="Invoice number" autoComplete="off" error={errors.invoiceNumber?.message} {...register('invoiceNumber')} />
            <TextField
              label="Purchase date"
              type="date"
              max={today}
              disabled={openingStock && Boolean(startDate)}
              hint={openingStock && startDate ? 'Opening stock is dated your accounting start date' : undefined}
              error={errors.purchaseDate?.message}
              {...register('purchaseDate')}
            />
            <SupplierField
              label="Supplier"
              labelNote={paymentType === 'CREDIT' ? undefined : 'optional'}
              value={watch('supplierName')}
              error={errors.supplierName?.message}
              hint="Known suppliers are suggested as you type."
              {...register('supplierName')}
            />
            <TextField
              label="Supplier phone"
              labelNote="optional"
              type="tel"
              inputMode="tel"
              autoComplete="off"
              error={errors.supplierPhone?.message}
              {...register('supplierPhone')}
            />
          </div>
          {(startDate || openingStock) && (
            <label className="mt-4 flex items-start gap-3 rounded-lg border border-input p-3 text-sm">
              <input type="checkbox" className="mt-0.5 size-4 accent-[var(--primary)]" {...register('openingStock')} disabled={!startDate} />
              <span>
                <span className="block font-medium">This is opening stock</span>
                <span className="block text-muted-foreground">
                  {startDate
                    ? `Stock you already had on ${formatDate(startDate)}, when your books start. Nothing is paid or owed; its value is part of the opening capital.`
                    : 'Set your opening balances first.'}
                </span>
              </span>
            </label>
          )}
          {errors.openingStock?.message && <p className="mt-2 text-sm text-danger">{errors.openingStock.message}</p>}
          <TextAreaField
            className="mt-4"
            id="purchase-notes"
            label="Notes"
            labelNote="optional"
            rows={2}
            maxLength={1000}
            {...register('notes')}
          />
        </Card>

        <Card title="Products" description="Type a category that doesn't exist yet and it is created when you save.">
          <ol className="space-y-4">
            {fields.map((field, index) => {
              const line = lines[index] ?? field;
              const lineErrors = errors.lines?.[index];
              const existing = Boolean(line.existingId);
              const unit = existing ? line.existingUnit : line.unit;
              const quantity = Number(line.quantity) || 0;
              const nameField = register(`lines.${index}.productName`);
              return (
                <li key={field.id} className="rounded-xl border border-border p-4" aria-label={`Line ${index + 1}`}>
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                      Line {index + 1}
                      {line.productName.trim() !== '' &&
                        (existing ? (
                          <Badge tone="green">Existing product · restock</Badge>
                        ) : (
                          <Badge tone="blue">New product</Badge>
                        ))}
                    </div>
                    {fields.length > 1 && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => remove(index)}
                        className="text-danger hover:bg-danger-soft"
                        aria-label={`Remove line ${index + 1}`}
                      >
                        <Trash2 aria-hidden />
                        Remove
                      </Button>
                    )}
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
                    <div className="sm:col-span-2 lg:col-span-2">
                      <ProductNameField
                        label="Product name"
                        value={line.productName}
                        error={lineErrors?.productName?.message}
                        inputRef={nameField.ref}
                        onChange={(value) =>
                          setValue(`lines.${index}.productName`, value, { shouldDirty: true, shouldValidate: Boolean(lineErrors?.productName) })
                        }
                        onMatch={(product) => match(index, product)}
                        onPick={(product) => pick(index, product)}
                      />
                    </div>
                    <TextField
                      label={`Quantity (${unit})`}
                      inputMode="decimal"
                      autoComplete="off"
                      error={lineErrors?.quantity?.message}
                      {...register(`lines.${index}.quantity`)}
                    />
                    <TextField
                      label="Cost price"
                      inputMode="decimal"
                      autoComplete="off"
                      error={lineErrors?.unitCost?.message}
                      {...register(`lines.${index}.unitCost`)}
                    />
                    <TextField
                      label="Selling price"
                      inputMode="decimal"
                      autoComplete="off"
                      error={lineErrors?.sellingPrice?.message}
                      {...register(`lines.${index}.sellingPrice`)}
                    />
                    <TextField
                      label="Low-stock level"
                      inputMode="decimal"
                      autoComplete="off"
                      error={lineErrors?.lowStockThreshold?.message}
                      {...register(`lines.${index}.lowStockThreshold`)}
                    />
                  </div>
                  {line.productName.trim() !== '' && (
                    <div className="mt-4 grid gap-4 sm:grid-cols-3">
                      {!existing && (
                        <SelectField id={`line-${field.id}-unit`} label="Unit" {...register(`lines.${index}.unit`)}>
                          {UNITS.map((u) => (
                            <option key={u} value={u}>
                              {u}
                            </option>
                          ))}
                        </SelectField>
                      )}
                      <CreatableCombobox
                        label="Category"
                        labelNote="optional"
                        value={line.categoryName}
                        onChange={(value) => setValue(`lines.${index}.categoryName`, value, { shouldDirty: true })}
                        options={categoryNames}
                        noneLabel="No category"
                        newLabel="New category"
                        hint={existing ? 'Changing it moves the product to that category.' : undefined}
                        error={lineErrors?.categoryName?.message}
                      />
                      {!existing && (
                        <TextField
                          label="SKU (optional)"
                          autoComplete="off"
                          hint="Left empty, one is created"
                          error={lineErrors?.sku?.message}
                          {...register(`lines.${index}.sku`)}
                        />
                      )}
                    </div>
                  )}
                  {quantity > 0 && (
                    <p className="mt-3 text-sm text-muted-foreground">
                      {formatQuantity(quantity, unit)} · cost {formatMoney(roundCents(quantity * (Number(line.unitCost) || 0)), currency)} ·
                      selling value {formatMoney(quantity * (Number(line.sellingPrice) || 0), currency)}
                    </p>
                  )}
                </li>
              );
            })}
          </ol>
          {errors.lines?.root?.message && <p className="mt-3 text-sm text-danger">{errors.lines.root.message}</p>}
          {errors.lines?.message && <p className="mt-3 text-sm text-danger">{errors.lines.message}</p>}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Button variant="secondary" onClick={() => append(emptyLine())}>
              <Plus aria-hidden /> Add product
            </Button>
            <Button variant="ghost" onClick={() => setCategoriesOpen(true)}>
              <Tags aria-hidden /> Manage categories
            </Button>
          </div>
          <CategoriesDialog open={categoriesOpen} onClose={() => setCategoriesOpen(false)} />
        </Card>

        {!openingStock && (
        <Card title="Payment" description="Stock and prices are updated as soon as you save, however the invoice is paid.">
          <fieldset>
            <legend className="sr-only">How is this invoice paid?</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {(
                [
                  { value: 'PAID', title: 'Paid now', text: 'Paid in full with the invoice.', icon: Banknote },
                  { value: 'CREDIT', title: 'On credit', text: 'The supplier is paid later, in full or in part.', icon: HandCoins },
                ] as const
              ).map((option) => (
                <label
                  key={option.value}
                  className={cn(
                    'flex cursor-pointer gap-3 rounded-lg border p-4 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring',
                    paymentType === option.value ? 'border-primary bg-primary-soft' : 'border-input hover:bg-accent/60',
                  )}
                >
                  <input type="radio" value={option.value} className="sr-only" {...register('paymentType')} />
                  <option.icon
                    className={cn('mt-0.5 size-5 shrink-0', paymentType === option.value ? 'text-primary-soft-foreground' : 'text-muted-foreground')}
                    aria-hidden
                  />
                  <span>
                    <span className="block font-medium">{option.title}</span>
                    <span className="block text-sm text-muted-foreground">{option.text}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          {paymentType === 'PAID' && (
            <div className="mt-4 max-w-xs">
              <AccountSelect label="Paid from" {...register('paymentAccount')} />
            </div>
          )}
          {paymentType === 'CREDIT' && (
            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              <TextField
                label="Amount paid now"
                labelNote="optional"
                inputMode="decimal"
                autoComplete="off"
                placeholder="0.00"
                error={errors.amountPaidNow?.message}
                {...register('amountPaidNow')}
              />
              <SelectField
                label="Paid now by"
                disabled={!amountPaidNow}
                {...register('paidNowMethod', { onChange: (e) => setValue('paymentAccount', accountForMethod(e.target.value)) })}
              >
                {DEBT_PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {DEBT_PAYMENT_LABELS[m]}
                  </option>
                ))}
              </SelectField>
              <AccountSelect label="From account" disabled={!amountPaidNow} {...register('paymentAccount')} />
              <TextField
                label="Due date"
                labelNote="optional"
                type="date"
                min={purchaseDate || today}
                error={errors.dueDate?.message}
                {...register('dueDate')}
              />
              <p className="text-sm text-muted-foreground sm:col-span-3">
                The supplier will be owed{' '}
                <MoneyText
                  value={Math.max(0, totals.cost - (Number(amountPaidNow) || 0))}
                  className="font-semibold text-foreground"
                />
                . Record later payments on the Payables page.
              </p>
            </div>
          )}
        </Card>
        )}

        <Card title="Totals">
          <dl className="grid gap-3 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-muted-foreground">Total cost</dt>
              <dd className="text-lg font-semibold tabular-nums text-foreground">{formatMoney(totals.cost, currency)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Total selling value</dt>
              <dd className="text-lg font-semibold tabular-nums text-foreground">{formatMoney(totals.selling, currency)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Expected profit</dt>
              <dd className="text-lg font-semibold tabular-nums text-foreground">
                {formatMoney(totals.selling - totals.cost, currency)}
              </dd>
            </div>
          </dl>
        </Card>

        {generalError && <Alert>{generalError}</Alert>}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" asChild>
            <Link to="/purchases">Cancel</Link>
          </Button>
          <Button type="submit" loading={save.isPending}>
            Save purchase
          </Button>
        </div>
      </form>
    </div>
  );
}
