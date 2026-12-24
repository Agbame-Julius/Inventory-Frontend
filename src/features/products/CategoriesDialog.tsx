import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Archive, ArchiveRestore, Check, Pencil, Plus, X } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { SkeletonRows } from '../../components/ui/Skeleton';
import { ErrorState } from '../../components/ui/States';
import { inputClassName } from '../../components/ui/TextField';
import { normaliseLabel } from '../../components/ui/CreatableCombobox';
import { ApiError } from '../../lib/api/http';
import {
  archiveCategory,
  createCategory,
  fetchAllCategories,
  productKeys,
  renameCategory,
  restoreCategory,
  type Category,
} from './api';

function problem(error: unknown): string {
  if (error instanceof ApiError) {
    return error.fieldErrors.name ?? error.message;
  }
  return 'Something went wrong. Try again.';
}

/**
 * List, add, rename, archive and restore product categories. Categories are
 * never deleted; one still used by products on sale can't be archived.
 * Purchases also create categories as they are typed.
 */
export function CategoriesDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [showArchived, setShowArchived] = useState(false);
  const [newName, setNewName] = useState('');
  const [newError, setNewError] = useState<string | null>(null);
  const categories = useQuery({ queryKey: productKeys.allCategories, queryFn: fetchAllCategories, enabled: open });

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: productKeys.categories });
    void queryClient.invalidateQueries({ queryKey: productKeys.all });
  };

  const add = useMutation({
    mutationFn: (name: string) => createCategory(name),
    onSuccess: (category) => {
      setNewName('');
      setNewError(null);
      refresh();
      toast.success(`Category "${category.name}" added`);
    },
    onError: (error) => setNewError(problem(error)),
  });

  const all = categories.data ?? [];
  const visible = all.filter((c) => showArchived || !c.archived);
  const archivedCount = all.filter((c) => c.archived).length;

  return (
    <Modal open={open} onClose={onClose} size="lg" title="Categories" description="Rename or archive product categories. New ones are also created from the purchase form.">
      <form
        className="flex items-start gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const name = newName.trim().replace(/\s+/g, ' ');
          if (!name) {
            setNewError('Enter a category name');
            return;
          }
          add.mutate(name);
        }}
      >
        <div className="flex-1">
          <label htmlFor="new-category" className="sr-only">
            New category
          </label>
          <input
            id="new-category"
            value={newName}
            maxLength={100}
            placeholder="New category name"
            aria-invalid={newError ? true : undefined}
            aria-describedby={newError ? 'new-category-error' : undefined}
            onChange={(e) => {
              setNewName(e.target.value);
              setNewError(null);
            }}
            className={inputClassName(Boolean(newError))}
          />
          {newError && (
            <p id="new-category-error" className="mt-1.5 text-sm text-danger">
              {newError}
            </p>
          )}
        </div>
        <Button type="submit" loading={add.isPending}>
          <Plus aria-hidden /> Add
        </Button>
      </form>

      <div className="mt-5">
        {categories.isPending ? (
          <SkeletonRows rows={4} label="Loading categories" />
        ) : categories.isError ? (
          <ErrorState error={categories.error} onRetry={() => void categories.refetch()} compact />
        ) : visible.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">No categories yet.</p>
        ) : (
          <ul className="divide-y divide-border rounded-lg border border-border" aria-label="Categories">
            {visible.map((category) => (
              <CategoryRow key={category.id} category={category} all={all} onChanged={refresh} />
            ))}
          </ul>
        )}
        {archivedCount > 0 && (
          <button
            type="button"
            className="mt-3 text-sm font-medium text-primary hover:underline"
            onClick={() => setShowArchived((v) => !v)}
          >
            {showArchived ? 'Hide archived' : `Show archived (${archivedCount})`}
          </button>
        )}
      </div>
    </Modal>
  );
}

function CategoryRow({ category, all, onChanged }: { category: Category; all: Category[]; onChanged: () => void }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(category.name);
  const [error, setError] = useState<string | null>(null);

  const rename = useMutation({
    mutationFn: (next: string) => renameCategory(category.id, next),
    onSuccess: (updated) => {
      setEditing(false);
      setError(null);
      onChanged();
      toast.success(`Renamed to "${updated.name}"`);
    },
    onError: (e) => setError(problem(e)),
  });
  const archive = useMutation({
    mutationFn: () => (category.archived ? restoreCategory(category.id) : archiveCategory(category.id)),
    onSuccess: (updated) => {
      onChanged();
      toast.success(updated.archived ? `"${updated.name}" archived` : `"${updated.name}" restored`);
    },
    onError: (e) => toast.error(problem(e)),
  });

  const active = category.activeProductCount ?? 0;
  const count = category.productCount ?? 0;
  const save = () => {
    const next = name.trim().replace(/\s+/g, ' ');
    if (!next) {
      setError('Enter a category name');
      return;
    }
    const clash = all.find((c) => c.id !== category.id && normaliseLabel(c.name) === normaliseLabel(next));
    if (clash) {
      setError(clash.archived ? `An archived category is called "${clash.name}". Restore it instead.` : 'A category with this name already exists');
      return;
    }
    if (next === category.name) {
      setEditing(false);
      return;
    }
    rename.mutate(next);
  };

  return (
    <li className="flex flex-wrap items-center gap-3 px-4 py-3">
      {editing ? (
        <div className="min-w-0 flex-1">
          <label htmlFor={`rename-${category.id}`} className="sr-only">
            New name for {category.name}
          </label>
          <input
            id={`rename-${category.id}`}
            autoFocus
            value={name}
            maxLength={100}
            aria-invalid={error ? true : undefined}
            onChange={(e) => {
              setName(e.target.value);
              setError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                save();
              } else if (e.key === 'Escape') {
                setEditing(false);
                setName(category.name);
              }
            }}
            className={inputClassName(Boolean(error))}
          />
          {error && <p className="mt-1.5 text-sm text-danger">{error}</p>}
        </div>
      ) : (
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 truncate font-medium text-foreground">
            {category.name}
            {category.archived && <Badge tone="gray">Archived</Badge>}
          </p>
          <p className="text-sm text-muted-foreground">
            {count === 0 ? 'No products' : `${count} product${count === 1 ? '' : 's'}`}
            {count > active && active > 0 ? ` (${active} on sale)` : ''}
          </p>
        </div>
      )}
      <div className="flex items-center gap-1">
        {editing ? (
          <>
            <Button size="sm" onClick={save} loading={rename.isPending} aria-label={`Save the new name for ${category.name}`}>
              <Check aria-hidden /> Save
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setEditing(false);
                setName(category.name);
                setError(null);
              }}
              aria-label="Cancel renaming"
            >
              <X aria-hidden />
            </Button>
          </>
        ) : (
          <>
            <Button size="sm" variant="ghost" onClick={() => setEditing(true)} aria-label={`Rename ${category.name}`}>
              <Pencil aria-hidden /> Rename
            </Button>
            <Button
              size="sm"
              variant="ghost"
              loading={archive.isPending}
              disabled={!category.archived && active > 0}
              title={!category.archived && active > 0 ? 'Products on sale still use this category' : undefined}
              onClick={() => archive.mutate()}
              aria-label={category.archived ? `Restore ${category.name}` : `Archive ${category.name}`}
            >
              {category.archived ? <ArchiveRestore aria-hidden /> : <Archive aria-hidden />}
              {category.archived ? 'Restore' : 'Archive'}
            </Button>
          </>
        )}
      </div>
    </li>
  );
}
