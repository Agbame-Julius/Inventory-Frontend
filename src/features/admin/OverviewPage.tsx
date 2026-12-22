import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Alert } from '../../components/ui/Alert';
import { ErrorState, LoadingState, PageHeader } from '../../components/ui/States';
import { formatNumber } from '../../lib/format';
import { adminKeys, fetchOverview } from './api';

function Stat({ label, value, hint }: { label: string; value: number; hint?: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 text-3xl font-semibold tabular-nums text-foreground">{formatNumber(value)}</p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function OverviewPage() {
  const overview = useQuery({ queryKey: adminKeys.overview, queryFn: fetchOverview });

  return (
    <div className="space-y-6">
      <PageHeader title="Platform overview" />
      {overview.isPending && <LoadingState />}
      {overview.isError && <ErrorState error={overview.error} onRetry={() => void overview.refetch()} />}
      {overview.isSuccess && (
        <>
          {overview.data.failedCredentialSms > 0 && (
            <Alert tone="warning" title={`${overview.data.failedCredentialSms} credential SMS failed`}>
              Some users did not receive their login details.{' '}
              <Link to="/admin/tenants" className="font-medium underline">
                Review tenants
              </Link>
            </Alert>
          )}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Stat label="Tenants" value={overview.data.totalTenants} />
            <Stat label="Active tenants" value={overview.data.activeTenants} />
            <Stat label="Inactive tenants" value={overview.data.inactiveTenants} />
            <Stat
              label="Users"
              value={overview.data.totalUsers}
              hint={`${formatNumber(overview.data.tenantAdmins)} admins · ${formatNumber(overview.data.salesPersons)} sales`}
            />
          </div>
        </>
      )}
    </div>
  );
}
