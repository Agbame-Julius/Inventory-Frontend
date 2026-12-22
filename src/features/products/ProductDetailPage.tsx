import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Alert } from '../../components/ui/Alert';
import { Button, buttonClassName } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Pagination } from '../../components/ui/Pagination';
import { ErrorState, LoadingState, PageHeader } from '../../components/ui/States';
import { ApiError } from '../../lib/api/http';
import { formatMoney, formatQuantity } from '../../lib/format';
import { useAuth } from '../auth/AuthContext';
import {
  archiveProduct,
  fetchProduct,
  fetchProductMovements,
  productKeys,
  restoreProduct,
  inventoryKeys,
  type Product,
} from './api';
import { MovementList } from './MovementList';
import { InventoryAdjustDialog } from '../inventory/InventoryAdjustDialog';
import { StockStatusBadge } from './StockStatusBadge';

function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-2.5 first:pt-0 last:pb-0">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium text-foreground">{value}</dd>
    </div>
  );
}

export function ProductDetailPage() {
  const { productId = '' } = useParams();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [adjusting, setAdjusting] = useState(false);
  const [confirm, setConfirm] = useState<'archive' | 'restore' | null>(null);
  const [historyPage, setHistoryPage] = useState(0);

  const product = useQuery({ queryKey: productKeys.detail(productId), queryFn: () => fetchProduct(productId) });
  const movements = useQuery({
    queryKey: productKeys.movements(productId, historyPage),
    queryFn: () => fetchProductMovements(productId, historyPage),
  });

  const applyUpdate = (updated: Product) => {
    queryClient.setQueryData(productKeys.detail(productId), updated);
    void queryClient.invalidateQueries({ queryKey: productKeys.lists });
    void queryClient.invalidateQueries({ queryKey: ['products', 'movements', productId] });
    void queryClient.invalidateQueries({ queryKey: ['products', 'ledger'] });
    void queryClient.invalidateQueries({ queryKey: inventoryKeys.all });
  };

  const archive = useMutation({
    mutationFn: () => (confirm === 'restore' ? restoreProduct(productId) : archiveProduct(productId)),
    onSuccess: (updated) => {
      applyUpdate(updated);
      setConfirm(null);
      toast.success(updated.archived ? 'Product archived' : 'Product restored');
    },
    onError: (error) => {
      setConfirm(null);
      toast.error(error instanceof ApiError ? error.message : 'Action failed');
    },
  });

  if (product.isPending) {
    return <LoadingState />;
  }
  if (product.isError) {
    return <ErrorState error={product.error} onRetry={() => void product.refetch()} />;
  }
  const p = product.data;
  const currency = user?.currencyCode;
  const margin = p.sellingPrice > 0 ? ((p.sellingPrice - p.costPrice) / p.sellingPrice) * 100 : null;

  return (
    <div className="mx-auto max-w-3xl">
      <Link to="/purchases" className="text-sm font-medium text-primary hover:underline">
        ← All products
      </Link>
      <div className="mt-2">
        <PageHeader
          title={p.name}
          description={`${p.sku}${p.categoryName ? ` · ${p.categoryName}` : ''}`}
          actions={
            !p.archived && (
              <Link to={`/products/${p.id}/edit`} className={buttonClassName('secondary')}>
                Edit
              </Link>
            )
          }
        />
      </div>

      <div className="space-y-6">
        {p.archived && (
          <Alert tone="warning" title="This product is archived">
            It is hidden from product lists and cannot be sold or bought. Its history is kept.
          </Alert>
        )}

        <Card title="Stock">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-3xl font-semibold tabular-nums text-foreground">{formatQuantity(p.stockQuantity, p.unit)}</p>
              <div className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
                <span>Low-stock level: {formatQuantity(p.lowStockThreshold, p.unit)}</span>
                <StockStatusBadge product={p} />
              </div>
            </div>
            {!p.archived && (
              <div className="flex flex-wrap gap-2">
                <Link to={`/purchases/new?product=${encodeURIComponent(p.name)}`} className={buttonClassName()}>
                  Buy more
                </Link>
                <Button variant="secondary" onClick={() => setAdjusting(true)}>
                  Adjust stock
                </Button>
              </div>
            )}
          </div>
        </Card>

        <Card title="Prices" description="Set by the latest purchase of this product.">
          <dl className="divide-y divide-border text-sm">
            <Row label="Selling price" value={formatMoney(p.sellingPrice, currency)} />
            <Row label="Cost price" value={formatMoney(p.costPrice, currency)} />
            <Row label="Margin" value={margin === null ? '—' : `${margin.toFixed(1)}%`} />
            <Row label="Stock value at cost" value={formatMoney(p.stockValueCost, currency)} />
            <Row label="Stock value at selling price" value={formatMoney(p.stockValueSelling, currency)} />
            <Row label="Available for sale" value={p.active ? 'Yes' : 'No'} />
          </dl>
        </Card>

        <Card title="Stock history">
          {movements.isPending && <LoadingState />}
          {movements.isError && <ErrorState error={movements.error} onRetry={() => void movements.refetch()} />}
          {movements.isSuccess &&
            (movements.data.content.length === 0 ? (
              <p className="text-sm text-muted-foreground">No stock changes yet.</p>
            ) : (
              <>
                <MovementList movements={movements.data.content} />
                <Pagination
                  page={movements.data.page}
                  totalPages={movements.data.totalPages}
                  totalElements={movements.data.totalElements}
                  onPageChange={setHistoryPage}
                />
              </>
            ))}
        </Card>

        <div className="flex justify-end">
          {p.archived ? (
            <Button variant="secondary" onClick={() => setConfirm('restore')}>
              Restore product
            </Button>
          ) : (
            <Button variant="danger" onClick={() => setConfirm('archive')}>
              Archive product
            </Button>
          )}
        </div>
      </div>

      <InventoryAdjustDialog
        product={adjusting ? p : null}
        onClose={() => setAdjusting(false)}
        onSaved={(result) => {
          void queryClient.invalidateQueries({ queryKey: productKeys.detail(productId) });
          void queryClient.invalidateQueries({ queryKey: productKeys.lists });
          void queryClient.invalidateQueries({ queryKey: ['products', 'movements', productId] });
          void queryClient.invalidateQueries({ queryKey: inventoryKeys.all });
          setAdjusting(false);
          toast.success(`Stock is now ${formatQuantity(result.stockQuantity, result.unit)}`);
        }}
      />
      <ConfirmDialog
        open={confirm === 'archive'}
        title={`Archive ${p.name}?`}
        confirmLabel="Archive"
        tone="danger"
        loading={archive.isPending}
        onCancel={() => setConfirm(null)}
        onConfirm={() => archive.mutate()}
      >
        It will disappear from product lists and cannot be sold. Sales and stock history are kept, and you can restore
        it later.
      </ConfirmDialog>
      <ConfirmDialog
        open={confirm === 'restore'}
        title={`Restore ${p.name}?`}
        confirmLabel="Restore"
        loading={archive.isPending}
        onCancel={() => setConfirm(null)}
        onConfirm={() => archive.mutate()}
      >
        It comes back as inactive. Edit it and tick “Available for sale” when you want to sell it again. It can be
        bought again once restored.
      </ConfirmDialog>
    </div>
  );
}
