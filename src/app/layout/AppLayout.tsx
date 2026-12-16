import { Suspense } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { LoadingState } from '../../components/ui/States';
import { BoxLogo, LogoutIcon } from '../../components/ui/Icons';
import { ROLE_LABELS } from '../../lib/auth/types';
import { useAuth } from '../../features/auth/AuthContext';
import { NAV_ITEMS } from '../navigation';

/**
 * Signed-in shell. Desktop: sidebar. Phone: top bar plus a bottom tab bar
 * within thumb reach (sales people mostly use phones).
 */
export function AppLayout() {
  const { user, logout } = useAuth();
  if (!user) {
    return null;
  }
  const items = NAV_ITEMS[user.role];
  const subtitle = user.tenantName ?? ROLE_LABELS[user.role];

  return (
    <div className="min-h-screen md:flex">
      {/* Sidebar (md and up) */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white md:flex print:hidden">
        <div className="flex items-center gap-3 px-5 py-5">
          <BoxLogo />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-slate-900">Inventory</p>
            <p className="truncate text-xs text-slate-500">{subtitle}</p>
          </div>
        </div>
        <nav aria-label="Main" className="flex-1 space-y-1 px-3">
          {items.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${
                  isActive ? 'bg-brand-50 text-brand-800' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`
              }
            >
              <Icon />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-slate-200 p-4">
          <p className="truncate text-sm font-medium text-slate-900">{user.fullName}</p>
          <p className="truncate text-xs text-slate-500">{ROLE_LABELS[user.role]}</p>
          <button
            type="button"
            onClick={() => void logout()}
            className="mt-3 flex w-full items-center gap-2 rounded-lg px-2 py-2 text-sm text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          >
            <LogoutIcon /> Sign out
          </button>
        </div>
      </aside>

      {/* Top bar (phones) */}
      <header className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur md:hidden print:hidden">
        <div className="flex min-w-0 items-center gap-2">
          <BoxLogo width={24} height={24} />
          <span className="truncate text-sm font-semibold text-slate-900">{subtitle}</span>
        </div>
        <button
          type="button"
          onClick={() => void logout()}
          aria-label="Sign out"
          className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"
        >
          <LogoutIcon />
        </button>
      </header>

      <main className="flex-1 px-4 pt-6 pb-24 sm:px-6 md:px-8 md:pb-10">
        {/* Pages load on demand (see router.tsx). */}
        <Suspense fallback={<LoadingState />}>
          <Outlet />
        </Suspense>
      </main>

      {/* Bottom tab bar (phones) */}
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-10 flex border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden print:hidden"
      >
        {items.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex flex-1 flex-col items-center gap-0.5 py-2 text-xs font-medium ${
                isActive ? 'text-brand-700' : 'text-slate-500'
              }`
            }
          >
            <Icon />
            {label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
