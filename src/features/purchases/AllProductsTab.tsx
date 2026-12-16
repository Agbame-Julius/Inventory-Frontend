import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Pagination } from '../../components/ui/Pagination';
import { SortHeader, type SortDirection } from '../../components/ui/SortHeader';
import { Stat } from '../../components/ui/Stat';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { formatMoney, formatNumber, formatQuantity } from '../../lib/format';
import { useAuth } from '../auth/AuthContext';
import {
  fetchProducts,
  fetchProductSummary,
  productKeys,
  type ProductStatusFilter,
  type StockFilter,
} from '../products/api';
import { StockStatusBadge } from '../products/StockStatusBadge';

type Column =
  | 'name'
  | 'stockQuantity'
  | 'costPrice'
  | 'sellingPrice'
  | 'lowStockThreshold'
  | 'stockValueCost'
  | 'stockValueSelling';

const selectClass = 'min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm';

/** Every product with its stock, prices and what the stock is worth. */
export function AllProductsTab() {
  const { user } = useAuth();
  const currency = user?.currencyCode;
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<ProductStatusFilter>('current');
  const [stock, setStock] = useState<StockFilter>('any');
  const [sort, setSort] = useState<{ column: Column; direction: SortDirection }>({ column: 'name', direction: 'asc' });
  const [page, setPage] = useState(0);
  const debouncedSearch = useDebouncedValue(search.trim());

  const summary = useQuery({ queryKey: productKeys.summary, queryFn: fetchProductSummary });
  const params = {
    search: debouncedSearch,
    categoryId: '',
    status,
    stock,
    page,
    size: 20,
    sort: `${sort.column},${sort.direction}`,
  };
  const products = useQuery({
    queryKey: productKeys.list(params),
    queryFn: () => fetchProducts(params),
    placeholderData: keepPreviousData,
  });
  const filtered = debouncedSearch !== '' || status !== 'current' || stock !== 'any';
  const reset = <T,>(set: (value: T) => void) => (value: T) => {
    set(value);
    setPage(0);
  };
  const header = (label: string, column: Column, align: 'left' | 'right' = 'right') => (
    <SortHeader
      label={label}
      column={column}
      sort={sort}
      onSort={reset(setSort)}
      align={align}
      firstDirection={column === 'name' ? 'asc' : 'desc'}
    />
  );

  return (
    <div className="space-y-6">
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Stock value at cost" value={summary.data ? formatMoney(summary.data.totalCostValue, currency) : '—'} />
        <Stat
          label="Stock value at selling price"
          value={summary.data ? formatMoney(summary.data.totalSellingValue, currency) : '—'}
        />
        <Stat
          label="Expected profit"
          value={summary.data ? formatMoney(summary.data.expectedProfit, currency) : '—'}
          note="If all stock sells at today's prices"
        />
        <Stat
          label="Products"
          value={summary.data ? formatNumber(summary.data.productCount) : '—'}
          note={summary.data && summary.data.lowStockCount > 0 ? `${formatNumber(summary.data.lowStockCount)} low or out of stock` : undefined}
        />
      </dl>

      <div className="grid gap-3 sm:grid-cols-3">
        <input
          type="search"
          value={search}
          onChange={(e) => reset(setSearch)(e.target.value)}
          placeholder="Search name or SKU"
          aria-label="Search products"
          className={selectClass}
        />
        <select aria-label="Status" value={status} onChange={(e) => reset(setStatus)(e.target.value as ProductStatusFilter)} className={selectClass}>
          <option value="current">Active and inactive</option>
          <option value="active">Active only</option>
          <option value="inactive">Inactive only</option>
          <option value="archived">Archived</option>
        </select>
        <select aria-label="Stock level" value={stock} onChange={(e) => reset(setStock)(e.target.value as StockFilter)} className={selectClass}>
          <option value="any">Any stock level</option>
          <option value="low">Low or out of stock</option>
          <option value="out">Out of stock</option>
        </select>
      </div>

      {products.isPending && <LoadingState />}
      {products.isError && <ErrorState error={products.error} onRetry={() => void products.refetch()} />}
      {products.isSuccess && products.data.content.length === 0 && (
        <EmptyState title={filtered ? 'No products match these filters' : 'No products yet'}>
          {filtered ? 'Try clearing a filter.' : 'Record your first purchase to add products.'}
        </EmptyState>
      )}
      {products.isSuccess && products.data.content.length > 0 && (
        <div>
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full min-w-[56rem] text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <tr>
                  {header('Product', 'name', 'left')}
                  {header('In stock', 'stockQuantity')}
                  {header('Cost price', 'costPrice')}
                  {header('Selling price', 'sellingPrice')}
                  {header('Low-stock level', 'lowStockThreshold')}
                  {header('Value at cost', 'stockValueCost')}
                  {header('Value at selling', 'stockValueSelling')}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {products.data.content.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="px-3 py-3">
                      <Link to={`/products/${p.id}`} className="font-medium text-slate-900 hover:text-brand-700 hover:underline">
                        {p.name}
                      </Link>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span>
                          {p.sku}
                          {p.categoryName ? ` · ${p.categoryName}` : ''}
                        </span>
                        <StockStatusBadge product={p} />
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">{formatQuantity(p.stockQuantity, p.unit)}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{formatMoney(p.costPrice, currency)}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{formatMoney(p.sellingPrice, currency)}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{formatQuantity(p.lowStockThreshold, p.unit)}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{formatMoney(p.stockValueCost, currency)}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{formatMoney(p.stockValueSelling, currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={products.data.page}
            totalPages={products.data.totalPages}
            totalElements={products.data.totalElements}
            onPageChange={setPage}
          />
        </div>
      )}
    </div>
  );
}
