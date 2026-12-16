import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { buttonClassName } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Pagination } from '../../components/ui/Pagination';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '../../components/ui/States';
import { TextField } from '../../components/ui/TextField';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { periodRange, type Period } from '../../lib/dates';
import { useAuth } from '../auth/AuthContext';
import { fetchMySales, saleKeys, type SaleFilters } from './api';
import { PeriodPicker } from './PeriodPicker';
import { SalesList } from './SalesList';

type Choice = Period | 'all';
const CHOICES: Choice[] = ['today', 'yesterday', 'week', 'month', 'all'];

/** The signed-in seller's own sales. */
export function MySalesPage() {
  const { user } = useAuth();
  const [period, setPeriod] = useState<Choice>('today');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search);
  const [page, setPage] = useState(0);

  const range = period === 'all' ? {} : periodRange(period, user?.tenantTimezone);
  const filters: SaleFilters = { ...range, search: debouncedSearch };
  const sales = useQuery({
    queryKey: saleKeys.mine(filters, page),
    queryFn: () => fetchMySales(filters, page),
    placeholderData: keepPreviousData,
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="My sales"
        description="Sales you recorded. Open one to see or print its receipt."
        actions={
          <Link to="/sell" className={buttonClassName()}>
            New sale
          </Link>
        }
      />
      <Card>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <PeriodPicker
            value={period}
            options={CHOICES}
            onChange={(value) => {
              setPeriod(value);
              setPage(0);
            }}
          />
          <TextField
            label="Sale number"
            type="search"
            inputMode="numeric"
            placeholder="e.g. 245"
            className="sm:w-40"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(0);
            }}
          />
        </div>
        <div className="mt-4">
          {sales.isPending && <LoadingState />}
          {sales.isError && <ErrorState error={sales.error} onRetry={() => void sales.refetch()} />}
          {sales.isSuccess && sales.data.content.length === 0 && <EmptyState title="No sales in this period" />}
          {sales.isSuccess && sales.data.content.length > 0 && (
            <>
              <SalesList sales={sales.data.content} linkPrefix="/my-sales" showSeller={false} />
              <Pagination
                page={sales.data.page}
                totalPages={sales.data.totalPages}
                totalElements={sales.data.totalElements}
                onPageChange={setPage}
              />
            </>
          )}
        </div>
      </Card>
    </div>
  );
}
