import { useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { CalendarDays, ChevronDown } from 'lucide-react';
import { PERIOD_LABELS, periodRange, type DateRange, type Period } from '../../lib/dates';
import { formatDate } from '../../lib/format';
import { cn } from '../../lib/cn';
import { Button } from './Button';
import { TextField } from './TextField';

export type RangeValue = { choice: Period | 'all' | 'custom'; range: DateRange | null };

const ALL_LABEL = 'All time';

/**
 * A button showing the chosen period ("This month"); it opens quick periods
 * and a custom from/to. Dates are calendar days in the business's time zone.
 * {@code range} is null for "all time".
 */
export function DateRangePicker({
  value,
  onChange,
  options = ['today', 'week', 'month', 'last30'],
  allowAll = false,
  today,
  timeZone,
  label = 'Period',
  className,
}: {
  value: RangeValue;
  onChange: (value: RangeValue) => void;
  options?: Period[];
  allowAll?: boolean;
  today: string;
  timeZone?: string;
  label?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState(value.range?.from ?? today);
  const [to, setTo] = useState(value.range?.to ?? today);
  const invalid = !from || !to || to < from;

  const text =
    value.choice === 'all'
      ? ALL_LABEL
      : value.choice === 'custom' && value.range
        ? value.range.from === value.range.to
          ? formatDate(value.range.from)
          : `${formatDate(value.range.from)} – ${formatDate(value.range.to)}`
        : PERIOD_LABELS[value.choice as Period];

  const choose = (choice: Period | 'all') => {
    onChange({ choice, range: choice === 'all' ? null : periodRange(choice, timeZone) });
    setOpen(false);
  };

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <Button variant="secondary" className={cn('justify-between', className)} aria-label={`${label}: ${text}`}>
          <CalendarDays aria-hidden />
          <span className="flex-1 truncate text-left">{text}</span>
          <ChevronDown className="opacity-60" aria-hidden />
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={6}
          className="z-50 w-[min(22rem,calc(100vw-2rem))] rounded-xl border border-border bg-popover p-3 text-foreground shadow-lg animate-pop"
        >
          <div role="group" aria-label={label} className="grid grid-cols-2 gap-1.5">
            {options.map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={value.choice === option}
                onClick={() => choose(option)}
                className={cn(
                  'min-h-9 rounded-lg px-3 text-left text-sm font-medium',
                  value.choice === option ? 'bg-primary text-primary-foreground' : 'hover:bg-accent',
                )}
              >
                {PERIOD_LABELS[option]}
              </button>
            ))}
            {allowAll && (
              <button
                type="button"
                aria-pressed={value.choice === 'all'}
                onClick={() => choose('all')}
                className={cn(
                  'min-h-9 rounded-lg px-3 text-left text-sm font-medium',
                  value.choice === 'all' ? 'bg-primary text-primary-foreground' : 'hover:bg-accent',
                )}
              >
                {ALL_LABEL}
              </button>
            )}
          </div>
          <form
            className="mt-3 border-t border-border pt-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (!invalid) {
                onChange({ choice: 'custom', range: { from, to } });
                setOpen(false);
              }
            }}
          >
            <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">Custom dates</p>
            <div className="grid grid-cols-2 gap-2">
              <TextField label="From" type="date" value={from} max={today} onChange={(e) => setFrom(e.target.value)} />
              <TextField
                label="To"
                type="date"
                value={to}
                max={today}
                onChange={(e) => setTo(e.target.value)}
                error={from && to && to < from ? 'Before the start' : undefined}
              />
            </div>
            <Button type="submit" size="sm" className="mt-3 w-full" disabled={invalid}>
              Apply dates
            </Button>
          </form>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
