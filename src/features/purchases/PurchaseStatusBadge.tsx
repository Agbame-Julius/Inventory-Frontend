import { debtStatus, StatusBadge } from '../../components/ui/StatusBadge';
import type { PurchaseListItem, PurchaseStatus } from './api';

export function PurchaseStatusBadge({ status }: { status: PurchaseStatus }) {
  return <StatusBadge status={status === 'VOIDED' ? 'VOIDED' : 'RECORDED'} />;
}

/** What is owed to the supplier on a purchase (voided purchases owe nothing). */
export function PurchasePaymentBadge({ purchase }: { purchase: Pick<PurchaseListItem, 'status' | 'paymentStatus' | 'overdue'> }) {
  if (purchase.status === 'VOIDED') {
    return <StatusBadge status="VOIDED" />;
  }
  return <StatusBadge status={debtStatus(purchase.paymentStatus, purchase.overdue)} />;
}
