import { Badge } from '../../components/ui/Badge';
import type { SaleStatus } from './api';

export function SaleStatusBadge({ status }: { status: SaleStatus }) {
  return status === 'VOIDED' ? <Badge tone="red">Voided</Badge> : <Badge tone="green">Completed</Badge>;
}
