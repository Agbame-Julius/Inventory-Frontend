import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ErrorState, LoadingState, PageHeader } from '../../components/ui/States';
import { formatDay } from '../../lib/dates';
import { formatDateTime, formatMoney } from '../../lib/format';
import { useAuth } from '../auth/AuthContext';
import { fetchPurchase, purchaseKeys } from './api';
import { PurchaseLines } from './PurchaseLines';
import { PurchaseStatusBadge } from './PurchaseStatusBadge';
import { VoidPurchaseDialog } from './VoidPurchaseDialog';

function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-2.5 first:pt-0 last:pb-0">
      <dt className="text-slate-500">{label}</dt>
      <dd className="text-right font-medium text-slate-900">{value}</dd>
    </div>
  );
}

export function PurchaseDetailPage() {
  const { purchaseId = '' } = useParams();
  const { user } = useAuth();
  const currency = user?.currencyCode;
  const [voiding, setVoiding] = useState(false);
  const purchase = useQuery({ queryKey: purchaseKeys.detail(purchaseId), queryFn: () => fetchPurchase(purchaseId) });

  if (purchase.isPending) {
    return <LoadingState />;
  }
  if (purchase.isError) {
    return <ErrorState error={purchase.error} onRetry={() => void purchase.refetch()} />;
  }
  const p = purchase.data;

  return (
    <div className="mx-auto max-w-4xl">
      <Link to="/purchases?tab=history" className="text-sm font-medium text-brand-700 hover:underline">
        ← Purchase history
      </Link>
      <div className="mt-2">
        <PageHeader
          title={`Invoice ${p.invoiceNumber}`}
          description={`${formatDay(p.purchaseDate)}${p.supplierName ? ` · ${p.supplierName}` : ''}`}
          actions={<PurchaseStatusBadge status={p.status} />}
        />
      </div>

      <div className="space-y-6">
        {p.status === 'VOIDED' && (
          <Alert tone="warning" title="This purchase was voided">
            {formatDateTime(p.voidedAt, user?.tenantTimezone)}
            {p.voidedByName ? ` by ${p.voidedByName}` : ''}: {p.voidReason}. Its stock was taken back out; the prices it
            set were kept. It is not counted in totals.
          </Alert>
        )}

        <Card title={`${p.lineCount} item${p.lineCount === 1 ? '' : 's'}`}>
          <PurchaseLines items={p.items} currency={currency} />
        </Card>

        <div className="grid gap-6 sm:grid-cols-2">
          <Card title="Totals">
            <dl className="divide-y divide-slate-100 text-sm">
              <Row label="Total cost" value={formatMoney(p.totalCost, currency)} />
              <Row label="Total selling value" value={formatMoney(p.totalSelling, currency)} />
              <Row label="Expected profit" value={formatMoney(p.expectedProfit, currency)} />
            </dl>
          </Card>
          <Card title="Recorded">
            <dl className="divide-y divide-slate-100 text-sm">
              <Row label="By" value={p.createdByName ?? '—'} />
              <Row label="On" value={formatDateTime(p.createdAt, user?.tenantTimezone)} />
              {p.notes && <Row label="Notes" value={p.notes} />}
            </dl>
          </Card>
        </div>

        {p.status === 'RECORDED' && (
          <div className="flex justify-end">
            <Button variant="danger" onClick={() => setVoiding(true)}>
              Void purchase
            </Button>
          </div>
        )}
      </div>

      <VoidPurchaseDialog purchase={p} open={voiding} onClose={() => setVoiding(false)} />
    </div>
  );
}
