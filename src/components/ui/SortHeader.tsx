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
  return (
    <th
      scope="col"
      aria-sort={active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'}
      className={`whitespace-nowrap px-3 py-2.5 font-medium ${align === 'right' ? 'text-right' : 'text-left'}`}
    >
      <button
        type="button"
        onClick={() => onSort({ column, direction: next })}
        className={`inline-flex items-center gap-1 rounded hover:text-slate-900 ${active ? 'text-slate-900' : ''}`}
      >
        {label}
        <span aria-hidden className={active ? '' : 'text-slate-300'}>
          {active && sort.direction === 'desc' ? '↓' : '↑'}
        </span>
      </button>
    </th>
  );
}
