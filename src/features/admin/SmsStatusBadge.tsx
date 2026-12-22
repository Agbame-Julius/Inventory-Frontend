import { CheckCircle2, CircleDashed, Clock, XCircle } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { StatusBadge } from '../../components/ui/StatusBadge';
import type { SmsStatus } from './api';

export function SmsStatusBadge({ status }: { status?: SmsStatus }) {
  switch (status) {
    case 'SENT':
      return <Badge tone="green" icon={<CheckCircle2 aria-hidden />}>SMS sent</Badge>;
    case 'FAILED':
      return <Badge tone="red" icon={<XCircle aria-hidden />}>SMS failed</Badge>;
    case 'PENDING':
      return <Badge tone="amber" icon={<Clock aria-hidden />}>SMS pending</Badge>;
    default:
      return <Badge icon={<CircleDashed aria-hidden />}>No SMS</Badge>;
  }
}

export function ActiveBadge({ active }: { active: boolean }) {
  return <StatusBadge status={active ? 'ACTIVE' : 'INACTIVE'} />;
}
