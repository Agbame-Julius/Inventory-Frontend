import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { z } from 'zod';
import { Alert } from '../../components/ui/Alert';
import { Button, buttonClassName } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ErrorState, LoadingState, PageHeader } from '../../components/ui/States';
import { TextField } from '../../components/ui/TextField';
import { ApiError } from '../../lib/api/http';
import { formatMoney, formatQuantity } from '../../lib/format';
import { useAuth } from '../auth/AuthContext';
import { createCategory, fetchCategories, fetchProduct, productKeys, updateProduct, type Product } from './api';
import { UNITS } from './units';

const schema = z.object({
  name: z.string().trim().min(1, 'Enter a product name').max(200),
  categoryId: z.string(),
  unit: z.enum(UNITS),
  active: z.boolean(),
});

type FormValues = z.infer<typeof schema>;
const FIELDS = ['name', 'categoryId', 'unit'];

/**
 * Small edits to a product (/products/:productId/edit): name, category, unit
 * and whether it is on sale. Quantity, prices and the low-stock level come
 * from purchases; stock is corrected with an adjustment on the Inventory page.
 */
export function ProductFormPage() {
  const { productId = '' } = useParams();
  const existing = useQuery({ queryKey: productKeys.detail(productId), queryFn: () => fetchProduct(productId) });

  if (existing.isPending) {
    return <LoadingState />;
  }
  if (existing.isError) {
    return <ErrorState error={existing.error} onRetry={() => void existing.refetch()} />;
  }
  return <ProductForm product={existing.data} key={existing.data.version} />;
}

function ProductForm({ product }: { product: Product }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [newCategory, setNewCategory] = useState<string | null>(null);
  const categories = useQuery({ queryKey: productKeys.categories, queryFn: fetchCategories });

  const {
    register,
    handleSubmit,
    setError,
    setValue,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: product.name,
      categoryId: product.categoryId ?? '',
      unit: product.unit as FormValues['unit'],
      active: product.active,
    },
  });

  const save = useMutation({
    mutationFn: (values: FormValues) =>
      updateProduct(product.id, {
        name: values.name,
        categoryId: values.categoryId || undefined,
        unit: values.unit,
        active: values.active,
        version: product.version,
      }),
    onSuccess: (saved) => {
      queryClient.setQueryData(productKeys.detail(saved.id), saved);
      void queryClient.invalidateQueries({ queryKey: productKeys.lists });
      toast.success('Product saved');
      navigate(`/products/${saved.id}`);
    },
    onError: (error) => {
      if (error instanceof ApiError) {
        Object.entries(error.fieldErrors).forEach(([field, message]) => {
          if (FIELDS.includes(field)) {
            setError(field as keyof FormValues, { message });
          }
        });
      }
    },
  });

  const addCategory = useMutation({
    mutationFn: (name: string) => createCategory(name),
    onSuccess: (category) => {
      queryClient.setQueryData(productKeys.categories, (old: typeof categories.data) =>
        [...(old ?? []), category].sort((a, b) => a.name.localeCompare(b.name)),
      );
      setValue('categoryId', category.id);
      setNewCategory(null);
    },
  });

  const saveError = save.error instanceof ApiError ? save.error : null;
  const generalError =
    saveError && Object.keys(saveError.fieldErrors).length === 0
      ? saveError.code === 'CONCURRENT_UPDATE'
        ? 'Someone else changed this product while you were editing. Reload the page to see their changes.'
        : saveError.message
      : null;

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={`Edit ${product.name}`} description={`SKU ${product.sku}`} />
      <form noValidate onSubmit={handleSubmit((values) => save.mutate(values))} className="space-y-6">
        {generalError && <Alert>{generalError}</Alert>}

        <Card title="Product">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField className="sm:col-span-2" label="Name" error={errors.name?.message} {...register('name')} />
            <div className="sm:col-span-2">
              <label htmlFor="categoryId" className="mb-1.5 block text-sm font-medium text-foreground">
                Category
              </label>
              <div className="flex gap-2">
                <select
                  id="categoryId"
                  className="block min-h-11 w-full rounded-lg border border-input bg-card px-3 text-base sm:text-sm"
                  {...register('categoryId')}
                >
                  <option value="">No category</option>
                  {categories.data?.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <Button variant="secondary" onClick={() => setNewCategory('')} aria-label="Add category">
                  +
                </Button>
              </div>
              {errors.categoryId?.message && <p className="mt-1.5 text-sm text-danger">{errors.categoryId.message}</p>}
              {newCategory !== null && (
                <div className="mt-2 flex gap-2">
                  <input
                    autoFocus
                    aria-label="New category name"
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    className="min-h-11 flex-1 rounded-lg border border-input px-3 text-base sm:text-sm"
                  />
                  <Button
                    variant="secondary"
                    loading={addCategory.isPending}
                    disabled={newCategory.trim() === ''}
                    onClick={() => addCategory.mutate(newCategory.trim())}
                  >
                    Add
                  </Button>
                </div>
              )}
              {addCategory.error instanceof ApiError && (
                <p className="mt-1.5 text-sm text-danger">{addCategory.error.message}</p>
              )}
            </div>
            <div>
              <label htmlFor="unit" className="mb-1.5 block text-sm font-medium text-foreground">
                Unit
              </label>
              <select
                id="unit"
                aria-invalid={errors.unit ? true : undefined}
                className="block min-h-11 w-full rounded-lg border border-input bg-card px-3 text-base sm:text-sm"
                {...register('unit')}
              >
                {UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
              {errors.unit?.message && <p className="mt-1.5 text-sm text-danger">{errors.unit.message}</p>}
            </div>
            <label className="flex min-h-11 items-center gap-2 self-end text-sm text-foreground">
              <input type="checkbox" className="h-4 w-4" {...register('active')} />
              Available for sale
            </label>
          </div>
        </Card>

        <Card title="Stock and prices">
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground">In stock</dt>
              <dd className="font-medium text-foreground">{formatQuantity(product.stockQuantity, product.unit)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Low-stock level</dt>
              <dd className="font-medium text-foreground">{formatQuantity(product.lowStockThreshold, product.unit)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Cost price</dt>
              <dd className="font-medium text-foreground">{formatMoney(product.costPrice, user?.currencyCode)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Selling price</dt>
              <dd className="font-medium text-foreground">{formatMoney(product.sellingPrice, user?.currencyCode)}</dd>
            </div>
          </dl>
          <p className="mt-4 text-sm text-muted-foreground">
            These change with each purchase of this product. To correct the quantity without a purchase, use an
            adjustment on the Inventory page.
          </p>
        </Card>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Link to={`/products/${product.id}`} className={buttonClassName('secondary')}>
            Cancel
          </Link>
          <Button type="submit" loading={save.isPending}>
            Save changes
          </Button>
        </div>
      </form>
    </div>
  );
}
