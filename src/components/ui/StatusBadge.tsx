import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  CircleDashed,
  CircleDot,
  Clock,
  type LucideIcon,
} from 'lucide-react';
import { Badge, type Tone } from './Badge';

export type Status =
  | 'PAID'
  | 'PARTIALLY_PAID'
  | 'OUTSTANDING'
  | 'OVERDUE'
  | 'VOIDED'
  | 'COMPLETED'
  | 'RECORDED'
  | 'IN_STOCK'
  | 'LOW'
  | 'OUT'
  | 'ACTIVE'
  | 'INACTIVE';

const STYLES: Record<Status, { tone: Tone; label: string; icon: LucideIcon }> = {
  PAID: { tone: 'green', label: 'Paid', icon: CheckCircle2 },
  PARTIALLY_PAID: { tone: 'blue', label: 'Part paid', icon: CircleDot },
  OUTSTANDING: { tone: 'amber', label: 'Outstanding', icon: Clock },
  OVERDUE: { tone: 'red', label: 'Overdue', icon: AlertTriangle },
  VOIDED: { tone: 'gray', label: 'Voided', icon: Ban },
  COMPLETED: { tone: 'green', label: 'Completed', icon: CheckCircle2 },
  RECORDED: { tone: 'green', label: 'Recorded', icon: CheckCircle2 },
  IN_STOCK: { tone: 'green', label: 'In stock', icon: CheckCircle2 },
  LOW: { tone: 'amber', label: 'Low stock', icon: AlertTriangle },
  OUT: { tone: 'red', label: 'Out of stock', icon: Ban },
  ACTIVE: { tone: 'green', label: 'Active', icon: CheckCircle2 },
  INACTIVE: { tone: 'gray', label: 'Inactive', icon: CircleDashed },
};

/**
 * One status pill used everywhere: colour, icon and word together, so it
 * reads for colour-blind users and in print. Pass {@code label} to reword.
 */
export function StatusBadge({ status, label }: { status: Status; label?: string }) {
  const style = STYLES[status];
  if (!style) {
    return null;
  }
  const Icon = style.icon;
  return (
    <Badge tone={style.tone} icon={<Icon aria-hidden />}>
      {label ?? style.label}
    </Badge>
  );
}

/** The debt status of a sale or purchase, with "Overdue" taking priority. */
export function debtStatus(paymentStatus: 'PAID' | 'PARTIALLY_PAID' | 'OUTSTANDING', overdue: boolean): Status {
  return overdue && paymentStatus !== 'PAID' ? 'OVERDUE' : paymentStatus;
}
