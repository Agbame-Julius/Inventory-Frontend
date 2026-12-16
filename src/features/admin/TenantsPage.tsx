import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { buttonClassName } from '../../components/ui/Button';
import { PlusIcon } from '../../components/ui/Icons';
import { Pagination } from '../../components/ui/Pagination';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '../../components/ui/States';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { formatDate } from '../../lib/format';
import { adminKeys, fetchTenants, type TenantStatusFilter } from './api';
import { ActiveBadge, SmsStatusBadge } from './SmsStatusBadge';

const PAGE_SIZE = 20;

export function TenantsPage() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<TenantStatusFilter>('all');
  const [page, setPage] = useState(0);
  const debouncedSearch = useDebouncedValue(search.trim());

  const params = { search: debouncedSearch, status, page, size: PAGE_SIZE };
  const tenants = useQuery({
    queryKey: adminKeys.tenantList(params),
    queryFn: () => fetchTenants(params),
    placeholderData: keepPreviousData,
  });

  const filtered = debouncedSearch !== '' || status !== 'all';

  return (
    <div>
      <PageHeader
        title="Tenants"
        description="Businesses using the platform"
        actions={
          <Link to="/admin/tenants/new" className={buttonClassName()}>
            <PlusIcon /> New tenant
          </Link>
        }
      />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <input
          type="search"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(0);
          }}
          placeholder="Search business, contact or admin"
          aria-label="Search tenants"
          className="min-h-11 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-base focus:outline-2 focus:outline-brand-600 sm:text-sm"
        />
        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as TenantStatusFilter);
            setPage(0);
          }}
          aria-label="Filter by status"
          className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-base sm:w-44 sm:text-sm"
        >
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
      </div>

      {tenants.isPending && <LoadingState />}
      {tenants.isError && <ErrorState error={tenants.error} onRetry={() => void tenants.refetch()} />}
      {tenants.isSuccess && tenants.data.content.length === 0 && (
        <EmptyState title={filtered ? 'No tenants match your search' : 'No tenants yet'}>
          {filtered ? 'Try a different search or status.' : 'Create the first tenant to onboard a business.'}
        </EmptyState>
      )}
      {tenants.isSuccess && tenants.data.content.length > 0 && (
        <>
          <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            {tenants.data.content.map((tenant) => (
              <li key={tenant.id}>
                <Link
                  to={`/admin/tenants/${tenant.id}`}
                  className="flex flex-col gap-2 px-4 py-4 hover:bg-slate-50 sm:flex-row sm:items-center sm:gap-4 sm:px-5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-slate-900">{tenant.name}</p>
                    <p className="truncate text-sm text-slate-500">
                      {tenant.adminName ? `${tenant.adminName} · ${tenant.adminPhone}` : tenant.contactPersonName}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-sm text-slate-500">
                    <ActiveBadge active={tenant.active} />
                    {tenant.credentialsSmsStatus === 'FAILED' && <SmsStatusBadge status="FAILED" />}
                    <span className="tabular-nums">
                      {tenant.userCount} user{tenant.userCount === 1 ? '' : 's'}
                    </span>
                    <span aria-hidden>·</span>
                    <span>Since {formatDate(tenant.createdAt)}</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          <Pagination
            page={tenants.data.page}
            totalPages={tenants.data.totalPages}
            totalElements={tenants.data.totalElements}
            onPageChange={setPage}
          />
        </>
      )}
    </div>
  );
}
