import { useQuery } from '@tanstack/react-query';
import { Spinner } from '../../components/Spinner';
import { ApiError } from '../../lib/api/http';
import { fetchPing } from './api';

/**
 * Landing page for the Phase 1 scaffold: confirms the frontend can reach the
 * API through the proxy. Replaced by the login flow in Phase 2.
 */
export function SystemStatusPage() {
  const ping = useQuery({ queryKey: ['system', 'ping'], queryFn: fetchPing });

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-10">
      <div className="rounded-xl border border-border bg-card p-6 shadow-sm">
        <h1 className="text-xl font-semibold text-foreground">Inventory Management</h1>
        <p className="mt-1 text-sm text-muted-foreground">System status</p>

        <div className="mt-6">
          {ping.isPending && <Spinner label="Checking API" />}

          {ping.isError && (
            <div role="alert" className="rounded-lg border border-danger-border bg-danger-soft p-3 text-sm text-danger">
              <p className="font-medium">API unavailable</p>
              <p className="mt-1">
                {ping.error instanceof ApiError ? ping.error.message : 'Unexpected error'}
              </p>
              <button
                type="button"
                onClick={() => void ping.refetch()}
                className="mt-3 rounded-md bg-danger-solid px-3 py-1.5 text-white hover:bg-danger-solid-hover"
              >
                Retry
              </button>
            </div>
          )}

          {ping.isSuccess && (
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
              <dt className="text-muted-foreground">API</dt>
              <dd>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-2 py-0.5 font-medium text-primary">
                  <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                  {ping.data.status}
                </span>
              </dd>
              <dt className="text-muted-foreground">Version</dt>
              <dd>{ping.data.version}</dd>
              <dt className="text-muted-foreground">Server time</dt>
              <dd>{new Date(ping.data.serverTime).toLocaleString()}</dd>
            </dl>
          )}
        </div>
      </div>
    </main>
  );
}
