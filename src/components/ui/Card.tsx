import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '../../lib/cn';

/** A surface for grouped content, with an optional title, description and header actions. */
export function Card({
  title,
  description,
  actions,
  children,
  className,
  padded = true,
}: {
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  /** false for content that sets its own padding (tables). */
  padded?: boolean;
}) {
  const hasHeader = Boolean(title || description || actions);
  return (
    <section className={cn('rounded-xl border border-border bg-card text-card-foreground shadow-card', className)}>
      {hasHeader && (
        <div className={cn('flex flex-wrap items-start justify-between gap-3', padded ? 'px-5 pt-5' : 'px-5 py-4')}>
          <div className="min-w-0">
            {title && <h2 className="text-base font-semibold">{title}</h2>}
            {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className={cn(padded && 'p-5', padded && hasHeader && 'pt-4')}>{children}</div>
    </section>
  );
}

export function CardSection({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('border-t border-border px-5 py-4', className)} {...rest} />;
}
