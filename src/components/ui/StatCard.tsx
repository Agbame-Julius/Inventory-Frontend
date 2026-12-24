import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownRight, ArrowUpRight, Minus, type LucideIcon } from 'lucide-react';
import { cn } from '../../lib/cn';

export interface Trend {
  /** Change against the previous period, as a fraction (0.12 = +12%); null when there is nothing to compare. */
  change: number | null;
  label?: string;
  /** For figures where going up is bad (e.g. overdue debts). */
  inverse?: boolean;
}

/**
 * A key figure: label, big number, optional trend against the previous
 * period and a note. With {@code to} the whole card is a link.
 */
export function StatCard({
  label,
  value,
  note,
  icon: Icon,
  trend,
  tone = 'default',
  to,
  className,
}: {
  label: string;
  value: ReactNode;
  note?: ReactNode;
  icon?: LucideIcon;
  trend?: Trend;
  tone?: 'default' | 'warning' | 'danger' | 'success';
  to?: string;
  className?: string;
}) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-2">
        <dt className="text-sm font-medium text-muted-foreground">{label}</dt>
        {Icon && (
          <span
            className={cn(
              'flex size-8 shrink-0 items-center justify-center rounded-lg',
              tone === 'default' && 'bg-primary-soft text-primary-soft-foreground',
              tone === 'warning' && 'bg-warning-soft text-warning',
              tone === 'danger' && 'bg-danger-soft text-danger',
              tone === 'success' && 'bg-success-soft text-success',
            )}
          >
            <Icon className="size-4" aria-hidden />
          </span>
        )}
      </div>
      <dd className="mt-2 text-2xl font-semibold tracking-tight tabular-nums text-foreground">{value}</dd>
      {(trend || note) && (
        <dd className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          {trend && <TrendPill trend={trend} />}
          {note && <span>{note}</span>}
        </dd>
      )}
    </>
  );
  const classes = cn(
    'block rounded-xl border border-border bg-card p-4 shadow-card',
    to && 'transition-colors hover:border-primary/40 hover:bg-accent/40',
    className,
  );
  return to ? (
    <Link to={to} className={classes}>
      <dl>{body}</dl>
    </Link>
  ) : (
    <div className={classes}>
      <dl>{body}</dl>
    </div>
  );
}

function TrendPill({ trend }: { trend: Trend }) {
  if (trend.change === null || !Number.isFinite(trend.change)) {
    return <span className="text-muted-foreground">{trend.label ?? 'No earlier figures'}</span>;
  }
  const up = trend.change > 0.0005;
  const down = trend.change < -0.0005;
  const good = trend.inverse ? down : up;
  const bad = trend.inverse ? up : down;
  const Icon = up ? ArrowUpRight : down ? ArrowDownRight : Minus;
  const percent = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 1 }).format(
    Math.abs(trend.change),
  );
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        className={cn(
          'inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-medium',
          good && 'bg-success-soft text-success',
          bad && 'bg-danger-soft text-danger',
          !good && !bad && 'bg-muted text-muted-foreground',
        )}
      >
        <Icon className="size-3" aria-hidden />
        <span>
          {up ? '+' : down ? '−' : ''}
          {percent}
        </span>
        <span className="sr-only">{up ? 'up' : down ? 'down' : 'no change'}</span>
      </span>
      {trend.label && <span>{trend.label}</span>}
    </span>
  );
}

/** Change from {@code previous} to {@code current} as a fraction, or null if there was nothing before. */
export function change(current: number, previous: number): number | null {
  if (previous === 0) {
    return current === 0 ? 0 : null;
  }
  return (current - previous) / Math.abs(previous);
}
