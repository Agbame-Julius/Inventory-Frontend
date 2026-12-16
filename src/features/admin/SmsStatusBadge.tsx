import { Badge } from '../../components/ui/Badge';
import type { SmsStatus } from './api';

export function SmsStatusBadge({ status }: { status?: SmsStatus }) {
  switch (status) {
    case 'SENT':
      return <Badge tone="green">SMS sent</Badge>;
    case 'FAILED':
      return <Badge tone="red">SMS failed</Badge>;
    case 'PENDING':
      return <Badge tone="amber">SMS pending</Badge>;
    default:
      return <Badge>No SMS</Badge>;
  }
}

export function ActiveBadge({ active }: { active: boolean }) {
  return active ? <Badge tone="green">Active</Badge> : <Badge>Inactive</Badge>;
}
