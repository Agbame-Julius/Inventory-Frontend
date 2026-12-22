import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { cn } from '../../lib/cn';
import { SortHeader, type SortDirection } from './SortHeader';
import { SkeletonRows } from './Skeleton';
import { EmptyState, ErrorState } from './States';
import { Pagination } from './Pagination';

export interface Column<T> {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  align?: 'left' | 'right';
  /** Sorts by this key when the table is sortable. */
  sortable?: boolean;
  className?: string;
}

export interface TableSort<K extends string = string> {
  column: K;
  direction: SortDirection;
}

interface DataTableProps<T> {
  /** Accessible name of the table, e.g. "Credit sales". */
  label: string;
  columns: Column<T>[];
  rows: T[] | undefined;
  rowKey: (row: T) => string;
  /** Rows open this page when clicked (keyboard: the first cell is a link-like button). */
  rowHref?: (row: T) => string;
  /** A ⋯ menu at the end of each row. */
  rowActions?: (row: T) => ReactNode;
  /** How a row looks on a phone (tables become cards below 768 px). */
  mobileCard: (row: T) => ReactNode;
  sort?: TableSort;
  onSort?: (sort: TableSort) => void;
  loading?: boolean;
  error?: unknown;
  onRetry?: () => void;
  empty?: ReactNode;
  /** Page info; Pagination is shown when there is more than one page. */
  page?: { number: number; totalPages: number; totalElements: number; onChange: (page: number) => void };
  /** Extra rows under the table (totals). */
  footer?: ReactNode;
  /** Header stays visible while the table scrolls inside this height. */
  maxHeight?: string;
}

/**
 * The app's table: sticky header, optional sorting, row actions and
 * pagination; on phones every row becomes a card. Loading shows skeleton
 * rows, a failure shows an inline error with retry, no rows the empty state.
 */
export function DataTable<T>({
  label,
  columns,
  rows,
  rowKey,
  rowHref,
  rowActions,
  mobileCard,
  sort,
  onSort,
  loading = false,
  error,
  onRetry,
  empty,
  page,
  footer,
  maxHeight = '70vh',
}: DataTableProps<T>) {
  const navigate = useNavigate();

  if (error) {
    return <ErrorState error={error} onRetry={onRetry} compact />;
  }
  if (loading && !rows) {
    return (
      <div className="rounded-xl border border-border bg-card shadow-card">
        <SkeletonRows label={`Loading ${label.toLowerCase()}`} />
      </div>
    );
  }
  if (!rows || rows.length === 0) {
    return <>{empty ?? <EmptyState title="Nothing to show" />}</>;
  }

  return (
    <div className={cn(loading && 'opacity-60 transition-opacity')} aria-busy={loading || undefined}>
      {/* Phones: cards */}
      <ul aria-label={label} className="space-y-2 md:hidden">
        {rows.map((row) => {
          const href = rowHref?.(row);
          return (
            <li key={rowKey(row)} className="flex items-stretch rounded-xl border border-border bg-card shadow-card">
              {href ? (
                <button
                  type="button"
                  onClick={() => navigate(href)}
                  className="flex min-w-0 flex-1 items-center gap-2 rounded-xl p-4 text-left hover:bg-accent/50"
                >
                  <div className="min-w-0 flex-1">{mobileCard(row)}</div>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                </button>
              ) : (
                <div className="min-w-0 flex-1 p-4">{mobileCard(row)}</div>
              )}
              {rowActions && <div className="flex items-start p-2">{rowActions(row)}</div>}
            </li>
          );
        })}
      </ul>

      {/* Tablets and up: table with a sticky header */}
      <div
        className="hidden overflow-auto rounded-xl border border-border bg-card shadow-card md:block"
        style={{ maxHeight }}
      >
        <table className="w-full text-sm">
          <caption className="sr-only">{label}</caption>
          <thead className="sticky top-0 z-10 bg-muted/95 text-xs uppercase tracking-wide text-muted-foreground backdrop-blur">
            <tr>
              {columns.map((column) =>
                column.sortable && sort && onSort ? (
                  <SortHeader
                    key={column.key}
                    label={column.header}
                    column={column.key}
                    sort={sort}
                    onSort={onSort}
                    align={column.align}
                    firstDirection={column.align === 'right' ? 'desc' : 'asc'}
                  />
                ) : (
                  <th
                    key={column.key}
                    scope="col"
                    className={cn(
                      'whitespace-nowrap px-3 py-2.5 font-medium',
                      column.align === 'right' ? 'text-right' : 'text-left',
                    )}
                  >
                    {column.header}
                  </th>
                ),
              )}
              {rowActions && (
                <th scope="col" className="w-12 px-3 py-2.5">
                  <span className="sr-only">Actions</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((row) => {
              const href = rowHref?.(row);
              return (
                <tr
                  key={rowKey(row)}
                  onClick={href ? () => navigate(href) : undefined}
                  className={cn('transition-colors', href && 'cursor-pointer hover:bg-accent/60')}
                >
                  {columns.map((column, index) => (
                    <td
                      key={column.key}
                      className={cn(
                        'px-3 py-3 align-middle',
                        column.align === 'right' && 'text-right tabular-nums',
                        column.className,
                      )}
                    >
                      {index === 0 && href ? (
                        <a
                          href={href}
                          onClick={(event) => {
                            event.preventDefault();
                            event.stopPropagation();
                            navigate(href);
                          }}
                          className="rounded font-medium text-foreground hover:text-primary"
                        >
                          {column.cell(row)}
                        </a>
                      ) : (
                        column.cell(row)
                      )}
                    </td>
                  ))}
                  {rowActions && (
                    <td className="px-2 py-1 text-right" onClick={(event) => event.stopPropagation()}>
                      {rowActions(row)}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
          {footer && <tfoot className="border-t border-border bg-muted/60 font-medium">{footer}</tfoot>}
        </table>
      </div>
      {page && (
        <Pagination
          page={page.number}
          totalPages={page.totalPages}
          totalElements={page.totalElements}
          onPageChange={page.onChange}
        />
      )}
    </div>
  );
}
