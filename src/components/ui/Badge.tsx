import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';

export type Tone = 'green' | 'gray' | 'red' | 'amber' | 'blue' | 'indigo';

const TONES: Record<Tone, string> = {
  green: 'bg-success-soft text-success ring-success-border',
  gray: 'bg-muted text-muted-foreground ring-border',
  red: 'bg-danger-soft text-danger ring-danger-border',
  amber: 'bg-warning-soft text-warning ring-warning-border',
  blue: 'bg-info-soft text-info ring-info-border',
  indigo: 'bg-primary-soft text-primary-soft-foreground ring-primary/30',
};

/** A small pill. Status pills also carry an icon so they read without colour (see StatusBadge). */
export function Badge({
  tone = 'gray',
  icon,
  children,
  className,
}: {
  tone?: Tone;
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset [&_svg]:size-3.5',
        TONES[tone],
        className,
      )}
    >
      {icon}
      {children}
    </span>
  );
}
