import { Badge } from '../../components/ui/Badge';
import type { PurchaseStatus } from './api';

export function PurchaseStatusBadge({ status }: { status: PurchaseStatus }) {
  return status === 'VOIDED' ? <Badge tone="red">Voided</Badge> : <Badge tone="green">Recorded</Badge>;
}
