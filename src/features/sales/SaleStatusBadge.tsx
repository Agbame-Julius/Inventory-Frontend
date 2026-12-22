import { debtStatus, StatusBadge } from '../../components/ui/StatusBadge';
import type { SaleListItem, SaleStatus } from './api';

export function SaleStatusBadge({ status }: { status: SaleStatus }) {
  return <StatusBadge status={status === 'VOIDED' ? 'VOIDED' : 'COMPLETED'} />;
}

/**
 * One badge per sale row: Voided wins; a credit sale shows its payment state
 * (Outstanding, Part paid, Paid, Overdue); a sale paid at the till "Paid".
 */
export function SaleRowBadge({ sale }: { sale: Pick<SaleListItem, 'status' | 'paymentStatus' | 'overdue'> }) {
  if (sale.status === 'VOIDED') {
    return <StatusBadge status="VOIDED" />;
  }
  return <StatusBadge status={debtStatus(sale.paymentStatus, sale.overdue)} />;
}
