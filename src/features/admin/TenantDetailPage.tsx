import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { ErrorState, LoadingState, PageHeader } from '../../components/ui/States';
import { ApiError } from '../../lib/api/http';
import { formatDate, formatDateTime } from '../../lib/format';
import { adminKeys, fetchTenant, resendCredentials, setTenantActive, type TenantDetail } from './api';
import { ActiveBadge, SmsStatusBadge } from './SmsStatusBadge';

type PendingAction = 'deactivate' | 'activate' | 'resend' | null;

function Row({ label, value }: { label: string; value?: ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-2.5 first:pt-0 last:pb-0">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium text-foreground break-all">{value ?? '—'}</dd>
    </div>
  );
}

export function TenantDetailPage() {
  const { tenantId = '' } = useParams();
  const queryClient = useQueryClient();
  const [pending, setPending] = useState<PendingAction>(null);

  const tenant = useQuery({ queryKey: adminKeys.tenant(tenantId), queryFn: () => fetchTenant(tenantId) });

  const onUpdated = (updated: TenantDetail) => {
    queryClient.setQueryData(adminKeys.tenant(tenantId), updated);
    void queryClient.invalidateQueries({ queryKey: adminKeys.tenantLists });
    void queryClient.invalidateQueries({ queryKey: adminKeys.overview });
    setPending(null);
  };
  const onFailed = (error: unknown) => {
    setPending(null);
    toast.error(error instanceof ApiError ? error.message : 'The action failed. Please try again.');
  };

  const statusMutation = useMutation({
    mutationFn: (active: boolean) => setTenantActive(tenantId, active),
    onSuccess: (updated) => {
      onUpdated(updated);
      toast.success(updated.active ? `${updated.name} was activated` : `${updated.name} was deactivated`);
    },
    onError: onFailed,
  });

  const resendMutation = useMutation({
    mutationFn: () => resendCredentials(tenantId),
    onSuccess: (updated) => {
      onUpdated(updated);
      if (updated.admin?.lastSms?.status === 'FAILED') {
        toast.error('The SMS failed again. Check the SMS provider settings.');
      } else {
        toast.success('New login details were sent');
      }
    },
    onError: onFailed,
  });

  if (tenant.isPending) {
    return <LoadingState />;
  }
  if (tenant.isError) {
    return <ErrorState error={tenant.error} onRetry={() => void tenant.refetch()} />;
  }

  const t = tenant.data;
  const admin = t.admin;
  const smsFailed = admin?.lastSms?.status === 'FAILED';

  return (
    <div className="mx-auto max-w-3xl">
      <Link to="/admin/tenants" className="text-sm font-medium text-primary hover:underline">
        ← All tenants
      </Link>
      <div className="mt-2">
        <PageHeader
          title={t.name}
          description={`Since ${formatDate(t.createdAt)}`}
          actions={
            t.active ? (
              <Button variant="danger" onClick={() => setPending('deactivate')}>
                Deactivate
              </Button>
            ) : (
              <Button onClick={() => setPending('activate')}>Activate</Button>
            )
          }
        />
      </div>

      <div className="space-y-6">
        {!t.active && (
          <Alert tone="warning" title="This tenant is deactivated">
            Its users cannot sign in{t.deactivatedAt ? ` (since ${formatDateTime(t.deactivatedAt)})` : ''}.
          </Alert>
        )}
        {smsFailed && t.active && (
          <Alert title="SMS failed – login details not delivered">
            <p>{admin?.lastSms?.error}</p>
            <Button variant="secondary" className="mt-3" onClick={() => setPending('resend')}>
              Resend login details
            </Button>
          </Alert>
        )}

        <Card title="Business">
          <dl className="divide-y divide-border text-sm">
            <Row label="Status" value={<ActiveBadge active={t.active} />} />
            <Row label="Address" value={t.address} />
            <Row label="Time zone" value={t.timezone} />
            <Row label="Currency" value={t.currencyCode} />
            <Row label="Users" value={`${t.activeUserCount} active of ${t.userCount}`} />
          </dl>
        </Card>

        <Card title="Contact person">
          <dl className="divide-y divide-border text-sm">
            <Row label="Name" value={t.contactPersonName} />
            <Row label="Phone" value={t.contactPhone} />
            <Row label="Email" value={t.contactEmail} />
          </dl>
        </Card>

        <Card title="Tenant admin">
          {admin ? (
            <>
              <dl className="divide-y divide-border text-sm">
                <Row label="Name" value={admin.fullName} />
                <Row label="Phone (login)" value={admin.phone} />
                <Row label="Email" value={admin.email} />
                <Row
                  label="Password"
                  value={admin.mustChangePassword ? 'Temporary – not yet changed' : 'Set by the admin'}
                />
                <Row label="Last sign-in" value={admin.lastLoginAt ? formatDateTime(admin.lastLoginAt) : 'Never'} />
              </dl>
              <div className="mt-5 flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <SmsStatusBadge status={admin.lastSms?.status} />
                  {admin.lastSms && <span>{formatDateTime(admin.lastSms.sentAt ?? admin.lastSms.createdAt)}</span>}
                </div>
                <Button variant="secondary" disabled={!t.active} onClick={() => setPending('resend')}>
                  Resend login details
                </Button>
              </div>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">No tenant admin found.</p>
          )}
        </Card>
      </div>

      <ConfirmDialog
        open={pending === 'deactivate'}
        title={`Deactivate ${t.name}?`}
        confirmLabel="Deactivate"
        tone="danger"
        loading={statusMutation.isPending}
        onCancel={() => setPending(null)}
        onConfirm={() => statusMutation.mutate(false)}
      >
        All {t.userCount} users of this business will be signed out and cannot sign in until you activate it again.
        No data is deleted.
      </ConfirmDialog>
      <ConfirmDialog
        open={pending === 'activate'}
        title={`Activate ${t.name}?`}
        confirmLabel="Activate"
        loading={statusMutation.isPending}
        onCancel={() => setPending(null)}
        onConfirm={() => statusMutation.mutate(true)}
      >
        Its users will be able to sign in again.
      </ConfirmDialog>
      <ConfirmDialog
        open={pending === 'resend'}
        title="Send new login details?"
        confirmLabel="Send"
        loading={resendMutation.isPending}
        onCancel={() => setPending(null)}
        onConfirm={() => resendMutation.mutate()}
      >
        {admin?.fullName ?? 'The admin'} gets a new temporary password by SMS at {admin?.phone}. Their current password
        stops working and they are signed out everywhere.
      </ConfirmDialog>
    </div>
  );
}
