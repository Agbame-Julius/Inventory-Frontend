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
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-xl font-semibold text-slate-900">Inventory Management</h1>
        <p className="mt-1 text-sm text-slate-500">System status</p>

        <div className="mt-6">
          {ping.isPending && <Spinner label="Checking API" />}

          {ping.isError && (
            <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              <p className="font-medium">API unavailable</p>
              <p className="mt-1">
                {ping.error instanceof ApiError ? ping.error.message : 'Unexpected error'}
              </p>
              <button
                type="button"
                onClick={() => void ping.refetch()}
                className="mt-3 rounded-md bg-red-600 px-3 py-1.5 text-white hover:bg-red-700"
              >
                Retry
              </button>
            </div>
          )}

          {ping.isSuccess && (
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
              <dt className="text-slate-500">API</dt>
              <dd>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-2 py-0.5 font-medium text-brand-700">
                  <span className="h-1.5 w-1.5 rounded-full bg-brand-500" />
                  {ping.data.status}
                </span>
              </dd>
              <dt className="text-slate-500">Version</dt>
              <dd>{ping.data.version}</dd>
              <dt className="text-slate-500">Server time</dt>
              <dd>{new Date(ping.data.serverTime).toLocaleString()}</dd>
            </dl>
          )}
        </div>
      </div>
    </main>
  );
}
