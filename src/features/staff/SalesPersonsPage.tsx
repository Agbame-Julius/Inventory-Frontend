import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { PlusIcon } from '../../components/ui/Icons';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '../../components/ui/States';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { ApiError } from '../../lib/api/http';
import { formatDateTime } from '../../lib/format';
import { SmsStatusBadge } from '../admin/SmsStatusBadge';
import {
  fetchSalesPersons,
  resetSalesPersonPassword,
  setSalesPersonActive,
  staffKeys,
  type SalesPerson,
  type StaffStatusFilter,
} from './api';
import { SalesPersonDialog } from './SalesPersonDialog';

type Pending = { kind: 'deactivate' | 'activate' | 'reset'; person: SalesPerson } | null;

export function SalesPersonsPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StaffStatusFilter>('all');
  const [editing, setEditing] = useState<SalesPerson | 'new' | null>(null);
  const [pending, setPending] = useState<Pending>(null);
  const debounced = useDebouncedValue(search.trim());

  const list = useQuery({
    queryKey: staffKeys.list(debounced, status),
    queryFn: () => fetchSalesPersons(debounced, status),
  });

  const refresh = () => void queryClient.invalidateQueries({ queryKey: staffKeys.lists });

  const action = useMutation({
    mutationFn: (p: NonNullable<Pending>) =>
      p.kind === 'reset' ? resetSalesPersonPassword(p.person.id) : setSalesPersonActive(p.person.id, p.kind === 'activate'),
    onSuccess: (person, p) => {
      refresh();
      setPending(null);
      if (p.kind === 'reset') {
        if (person.lastSmsStatus === 'FAILED') {
          toast.error(`The SMS to ${person.phone} failed. Try again later.`);
        } else {
          toast.success(`New temporary password sent to ${person.phone}`);
        }
      } else {
        toast.success(`${person.fullName} was ${person.active ? 'activated' : 'deactivated'}`);
      }
    },
    onError: (error) => {
      setPending(null);
      toast.error(error instanceof ApiError ? error.message : 'Action failed');
    },
  });

  return (
    <div>
      <PageHeader
        title="Sales persons"
        actions={
          <Button onClick={() => setEditing('new')}>
            <PlusIcon /> Add sales person
          </Button>
        }
      />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name, phone or email"
          aria-label="Search sales persons"
          className="min-h-11 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm"
        />
        <select
          aria-label="Filter by status"
          value={status}
          onChange={(e) => setStatus(e.target.value as StaffStatusFilter)}
          className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-base sm:w-44 sm:text-sm"
        >
          <option value="all">All</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
      </div>

      {list.isPending && <LoadingState />}
      {list.isError && <ErrorState error={list.error} onRetry={() => void list.refetch()} />}
      {list.isSuccess && list.data.content.length === 0 && (
        <EmptyState title={debounced || status !== 'all' ? 'Nobody matches your search' : 'No sales persons yet'}>
          {!debounced && status === 'all' && 'Add your staff so they can record sales from their phones.'}
        </EmptyState>
      )}
      {list.isSuccess && list.data.content.length > 0 && (
        <ul className="space-y-3">
          {list.data.content.map((person) => (
            <li key={person.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium text-slate-900">{person.fullName}</p>
                    {person.active ? <Badge tone="green">Active</Badge> : <Badge>Inactive</Badge>}
                    {person.mustChangePassword && <Badge tone="blue">Temporary password</Badge>}
                    {person.lastSmsStatus === 'FAILED' && <SmsStatusBadge status="FAILED" />}
                  </div>
                  <p className="mt-1 text-sm text-slate-500">
                    {person.phone}
                    {person.email ? ` · ${person.email}` : ''}
                  </p>
                  <p className="text-sm text-slate-500">
                    Last sign-in: {person.lastLoginAt ? formatDateTime(person.lastLoginAt) : 'never'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button variant="secondary" onClick={() => setEditing(person)}>
                    Edit
                  </Button>
                  {person.active && (
                    <Button variant="secondary" onClick={() => setPending({ kind: 'reset', person })}>
                      Reset password
                    </Button>
                  )}
                  {person.active ? (
                    <Button variant="ghost" onClick={() => setPending({ kind: 'deactivate', person })}>
                      Deactivate
                    </Button>
                  ) : (
                    <Button variant="ghost" onClick={() => setPending({ kind: 'activate', person })}>
                      Activate
                    </Button>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      <SalesPersonDialog
        open={editing !== null}
        salesPerson={editing === 'new' || editing === null ? undefined : editing}
        onClose={() => setEditing(null)}
        onSaved={(saved, created) => {
          refresh();
          setEditing(null);
          if (!created) {
            toast.success('Saved');
          } else if (saved.lastSmsStatus === 'FAILED') {
            toast.warning(`${saved.fullName} was added, but the SMS failed. Use “Reset password” to send a new one.`);
          } else {
            toast.success(`${saved.fullName} was added and sent their login details`);
          }
        }}
      />
      <ConfirmDialog
        open={pending?.kind === 'deactivate'}
        title={`Deactivate ${pending?.person.fullName}?`}
        confirmLabel="Deactivate"
        tone="danger"
        loading={action.isPending}
        onCancel={() => setPending(null)}
        onConfirm={() => pending && action.mutate(pending)}
      >
        They are signed out immediately and cannot sign in. Their sales history is kept.
      </ConfirmDialog>
      <ConfirmDialog
        open={pending?.kind === 'activate'}
        title={`Activate ${pending?.person.fullName}?`}
        confirmLabel="Activate"
        loading={action.isPending}
        onCancel={() => setPending(null)}
        onConfirm={() => pending && action.mutate(pending)}
      >
        They can sign in again with their current password.
      </ConfirmDialog>
      <ConfirmDialog
        open={pending?.kind === 'reset'}
        title={`Reset ${pending?.person.fullName}'s password?`}
        confirmLabel="Send new password"
        loading={action.isPending}
        onCancel={() => setPending(null)}
        onConfirm={() => pending && action.mutate(pending)}
      >
        A new temporary password is sent by SMS to {pending?.person.phone}. Their current password stops working and they
        are signed out everywhere.
      </ConfirmDialog>
    </div>
  );
}
