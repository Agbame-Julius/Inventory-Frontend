import { useState } from 'react';
import { useFieldArray, useForm, type FieldPath } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { z } from 'zod';
import { Alert } from '../../components/ui/Alert';
import { Badge } from '../../components/ui/Badge';
import { Button, buttonClassName } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { PlusIcon } from '../../components/ui/Icons';
import { PageHeader } from '../../components/ui/States';
import { TextField } from '../../components/ui/TextField';
import { ApiError } from '../../lib/api/http';
import { todayIn } from '../../lib/dates';
import { formatMoney, formatQuantity } from '../../lib/format';
import { useAuth } from '../auth/AuthContext';
import { fetchCategories, productKeys, stockKeys, type Product } from '../products/api';
import { UNITS, allowsFractions, isValidQuantity } from '../products/units';
import { createPurchase, purchaseKeys, type PurchaseInput } from './api';
import { normaliseName, ProductNameField } from './ProductNameField';

const MONEY = /^\d{1,10}(\.\d{1,2})?$/;

const lineSchema = z.object({
  productName: z.string().trim().min(1, 'Enter the product name').max(200, 'At most 200 characters'),
  quantity: z.string().trim().min(1, 'Enter the quantity'),
  unitCost: z.string().trim().min(1, 'Enter the cost price').regex(MONEY, 'Use a number with at most 2 decimals'),
  sellingPrice: z.string().trim().min(1, 'Enter the selling price').regex(MONEY, 'Use a number with at most 2 decimals'),
  lowStockThreshold: z.string().trim().min(1, 'Enter the low-stock level'),
  // For a new product only
  unit: z.enum(UNITS),
  categoryId: z.string(),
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
      notes: z.string().max(1000, 'At most 1000 characters'),
      lines: z.array(lineSchema).min(1, 'Add at least one product'),
    })
    .superRefine((values, ctx) => {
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

type FormValues = z.infer<ReturnType<typeof makeSchema>>;
type LineValues = FormValues['lines'][number];

const emptyLine = (productName = ''): LineValues => ({
  productName,
  quantity: '',
  unitCost: '',
  sellingPrice: '',
  lowStockThreshold: '',
  unit: 'pcs',
  categoryId: '',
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
  return ['invoiceNumber', 'purchaseDate', 'supplierName', 'notes', 'lines'].includes(field)
    ? (field as FieldPath<FormValues>)
    : null;
}

const selectClass = 'block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm';

/**
 * Record a supplier invoice. Each line restocks the product with that name
 * (prices and low-stock level are replaced by the ones entered) or creates a
 * new product. Everything is saved together, or nothing.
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
      notes: '',
      lines: [emptyLine(params.get('product') ?? '')],
    },
  });
  const { fields, append, remove } = useFieldArray({ control, name: 'lines' });
  const lines = watch('lines');

  const totals = lines.reduce(
    (sum, line) => {
      const quantity = Number(line.quantity) || 0;
      return {
        cost: sum.cost + quantity * (Number(line.unitCost) || 0),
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
        notes: values.notes.trim() || undefined,
        lines: values.lines.map((line) => ({
          productName: line.productName,
          quantity: line.quantity,
          unitCost: line.unitCost,
          sellingPrice: line.sellingPrice,
          lowStockThreshold: line.lowStockThreshold,
          ...(line.existingId
            ? {}
            : { unit: line.unit, categoryId: line.categoryId || undefined, sku: line.sku || undefined }),
        })),
      };
      return createPurchase(input);
    },
    onSuccess: (purchase) => {
      queryClient.setQueryData(purchaseKeys.detail(purchase.id), purchase);
      void queryClient.invalidateQueries({ queryKey: purchaseKeys.all });
      void queryClient.invalidateQueries({ queryKey: productKeys.all });
      void queryClient.invalidateQueries({ queryKey: stockKeys.all });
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
      <Link to="/purchases" className="text-sm font-medium text-brand-700 hover:underline">
        ← Purchases
      </Link>
      <div className="mt-2">
        <PageHeader
          title="New Purchase"
          description="Enter the supplier's invoice. Existing products are restocked and get the prices you enter; new names become new products."
        />
      </div>

      <form onSubmit={handleSubmit((values) => save.mutate(values))} noValidate className="space-y-6">
        <Card title="Invoice">
          <div className="grid gap-4 sm:grid-cols-3">
            <TextField label="Invoice number" autoComplete="off" error={errors.invoiceNumber?.message} {...register('invoiceNumber')} />
            <TextField label="Purchase date" type="date" max={today} error={errors.purchaseDate?.message} {...register('purchaseDate')} />
            <TextField
              label="Supplier (optional)"
              autoComplete="off"
              error={errors.supplierName?.message}
              {...register('supplierName')}
            />
          </div>
          <div className="mt-4">
            <label htmlFor="purchase-notes" className="mb-1.5 block text-sm font-medium text-slate-700">
              Notes (optional)
            </label>
            <textarea
              id="purchase-notes"
              rows={2}
              maxLength={1000}
              className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm"
              {...register('notes')}
            />
          </div>
        </Card>

        <Card title="Products">
          <ol className="space-y-4">
            {fields.map((field, index) => {
              const line = lines[index] ?? field;
              const lineErrors = errors.lines?.[index];
              const existing = Boolean(line.existingId);
              const unit = existing ? line.existingUnit : line.unit;
              const quantity = Number(line.quantity) || 0;
              const nameField = register(`lines.${index}.productName`);
              return (
                <li key={field.id} className="rounded-xl border border-slate-200 p-4" aria-label={`Line ${index + 1}`}>
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-medium text-slate-700">
                      Line {index + 1}
                      {line.productName.trim() !== '' &&
                        (existing ? (
                          <Badge tone="green">Existing product · restock</Badge>
                        ) : (
                          <Badge tone="blue">New product</Badge>
                        ))}
                    </div>
                    {fields.length > 1 && (
                      <button
                        type="button"
                        onClick={() => remove(index)}
                        className="min-h-9 rounded-lg px-2 text-sm font-medium text-red-700 hover:bg-red-50"
                        aria-label={`Remove line ${index + 1}`}
                      >
                        Remove
                      </button>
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
                  {!existing && line.productName.trim() !== '' && (
                    <div className="mt-4 grid gap-4 sm:grid-cols-3">
                      <div>
                        <label htmlFor={`line-${field.id}-unit`} className="mb-1.5 block text-sm font-medium text-slate-700">
                          Unit
                        </label>
                        <select id={`line-${field.id}-unit`} className={selectClass} {...register(`lines.${index}.unit`)}>
                          {UNITS.map((u) => (
                            <option key={u} value={u}>
                              {u}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor={`line-${field.id}-category`} className="mb-1.5 block text-sm font-medium text-slate-700">
                          Category (optional)
                        </label>
                        <select id={`line-${field.id}-category`} className={selectClass} {...register(`lines.${index}.categoryId`)}>
                          <option value="">No category</option>
                          {categories.data?.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                        {lineErrors?.categoryId?.message && (
                          <p className="mt-1.5 text-sm text-red-600">{lineErrors.categoryId.message}</p>
                        )}
                      </div>
                      <TextField
                        label="SKU (optional)"
                        autoComplete="off"
                        hint="Left empty, one is created"
                        error={lineErrors?.sku?.message}
                        {...register(`lines.${index}.sku`)}
                      />
                    </div>
                  )}
                  {quantity > 0 && (
                    <p className="mt-3 text-sm text-slate-500">
                      {formatQuantity(quantity, unit)} · cost {formatMoney(quantity * (Number(line.unitCost) || 0), currency)} ·
                      selling value {formatMoney(quantity * (Number(line.sellingPrice) || 0), currency)}
                    </p>
                  )}
                </li>
              );
            })}
          </ol>
          {errors.lines?.root?.message && <p className="mt-3 text-sm text-red-600">{errors.lines.root.message}</p>}
          {errors.lines?.message && <p className="mt-3 text-sm text-red-600">{errors.lines.message}</p>}
          <Button variant="secondary" className="mt-4" onClick={() => append(emptyLine())}>
            <PlusIcon /> Add product
          </Button>
        </Card>

        <Card title="Totals">
          <dl className="grid gap-3 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-slate-500">Total cost</dt>
              <dd className="text-lg font-semibold tabular-nums text-slate-900">{formatMoney(totals.cost, currency)}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Total selling value</dt>
              <dd className="text-lg font-semibold tabular-nums text-slate-900">{formatMoney(totals.selling, currency)}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Expected profit</dt>
              <dd className="text-lg font-semibold tabular-nums text-slate-900">
                {formatMoney(totals.selling - totals.cost, currency)}
              </dd>
            </div>
          </dl>
        </Card>

        {generalError && <Alert>{generalError}</Alert>}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Link to="/purchases" className={buttonClassName('secondary')}>
            Cancel
          </Link>
          <Button type="submit" loading={save.isPending}>
            Save purchase
          </Button>
        </div>
      </form>
    </div>
  );
}
