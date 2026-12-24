import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { cn } from '../../lib/cn';

export type SortDirection = 'asc' | 'desc';

/**
 * A table column header that sorts by its column. Clicking the active column
 * flips the direction; clicking another starts with {@code firstDirection}.
 */
export function SortHeader<K extends string>({
  label,
  column,
  sort,
  onSort,
  align = 'left',
  firstDirection = 'asc',
}: {
  label: string;
  column: K;
  sort: { column: K; direction: SortDirection };
  onSort: (sort: { column: K; direction: SortDirection }) => void;
  align?: 'left' | 'right';
  firstDirection?: SortDirection;
}) {
  const active = sort.column === column;
  const next: SortDirection = active ? (sort.direction === 'asc' ? 'desc' : 'asc') : firstDirection;
  const Icon = !active ? ArrowUpDown : sort.direction === 'desc' ? ArrowDown : ArrowUp;
  return (
    <th
      scope="col"
      aria-sort={active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'}
      className={cn('whitespace-nowrap px-3 py-2.5 font-medium', align === 'right' ? 'text-right' : 'text-left')}
    >
      <button
        type="button"
        onClick={() => onSort({ column, direction: next })}
        className={cn('inline-flex items-center gap-1 rounded hover:text-foreground', active && 'text-foreground')}
      >
        {label}
        <Icon className={cn('size-3.5', !active && 'opacity-40')} aria-hidden />
      </button>
    </th>
  );
}
