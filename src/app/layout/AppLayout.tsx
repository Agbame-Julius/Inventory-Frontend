import { Fragment, Suspense, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import * as Dialog from '@radix-ui/react-dialog';
import { useQuery } from '@tanstack/react-query';
import { LogOut, Menu, PanelLeftClose, PanelLeftOpen, ShieldCheck, ShoppingCart, UserRound, X } from 'lucide-react';
import { LoadingState } from '../../components/ui/States';
import { BoxLogo } from '../../components/ui/Icons';
import { ThemeToggle } from '../../components/ui/ThemeToggle';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuLink,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../../components/ui/DropdownMenu';
import { cn } from '../../lib/cn';
import { APP_NAME } from '../../lib/appName';
import { ROLE_LABELS, type Role, type UserProfile } from '../../lib/auth/types';
import { useAuth } from '../../features/auth/AuthContext';
import { businessKeys, fetchLogoUrl } from '../../features/business/api';
import { NAV_ITEMS, sectionTitle, type NavItem } from '../navigation';

const COLLAPSED_KEY = 'inventory.sidebarCollapsed';

function readCollapsed(): boolean {
  try {
    return window.localStorage.getItem(COLLAPSED_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Signed-in shell.
 * - Admins: collapsible sidebar; on phones it slides in from the menu button.
 * - Sales persons: top bar plus a bottom tab bar within thumb reach (they mostly use phones).
 * - The platform owner's console has a dark sidebar with a violet accent, so it never looks like a shop.
 */
export function AppLayout() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  if (!user) {
    return null;
  }
  const items = NAV_ITEMS[user.role];
  const isConsole = user.role === 'SUPER_ADMIN';
  const seller = user.role === 'SALES_PERSON';
  const title = sectionTitle(user.role, pathname);

  const toggleCollapsed = () => {
    setCollapsed((value) => {
      try {
        window.localStorage.setItem(COLLAPSED_KEY, value ? '0' : '1');
      } catch {
        // ignore
      }
      return !value;
    });
  };

  return (
    <div className="min-h-dvh bg-background md:flex">
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-card px-3 py-2 focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        Skip to content
      </a>

      {/* Sidebar (md and up) */}
      <aside
        className={cn(
          'sticky top-0 hidden h-dvh shrink-0 flex-col border-r transition-[width] duration-200 md:flex print:hidden',
          collapsed ? 'w-[4.5rem]' : 'w-64',
          isConsole ? 'border-console bg-console text-console-foreground' : 'border-border bg-card',
        )}
      >
        <SidebarContent
          user={user}
          items={items}
          collapsed={collapsed}
          isConsole={isConsole}
          onToggleCollapsed={toggleCollapsed}
        />
      </aside>

      {/* Sidebar on phones (admins and the platform owner) */}
      {!seller && (
        <Dialog.Root open={mobileOpen} onOpenChange={setMobileOpen}>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-950/50 animate-in md:hidden" />
            <Dialog.Content
              className={cn(
                'fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col shadow-xl md:hidden',
                isConsole ? 'bg-console text-console-foreground' : 'bg-card',
              )}
            >
              <Dialog.Title className="sr-only">Menu</Dialog.Title>
              <Dialog.Description className="sr-only">Main navigation</Dialog.Description>
              <Dialog.Close
                className="absolute right-3 top-4 rounded-lg p-2 text-muted-foreground hover:bg-accent"
                aria-label="Close menu"
              >
                <X className="size-5" aria-hidden />
              </Dialog.Close>
              <SidebarContent user={user} items={items} collapsed={false} isConsole={isConsole} />
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          user={user}
          title={title}
          showMenuButton={!seller}
          onMenu={() => setMobileOpen(true)}
          isConsole={isConsole}
        />
        <main id="main" className={cn('flex-1 px-4 pt-5 sm:px-6 md:px-8 md:pb-10', seller ? 'pb-28' : 'pb-10')}>
          <div className="mx-auto w-full max-w-7xl">
            {/* Pages load on demand (see router.tsx). */}
            <Suspense fallback={<LoadingState />}>
              <Outlet />
            </Suspense>
          </div>
        </main>
      </div>

      {/* Bottom tab bar (sales persons on phones) */}
      {seller && (
        <nav
          aria-label="Main"
          className="fixed inset-x-0 bottom-0 z-30 flex border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden print:hidden"
        >
          {items.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  'flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium',
                  isActive ? 'text-primary' : 'text-muted-foreground',
                )
              }
            >
              <Icon className="size-5" aria-hidden />
              {label}
            </NavLink>
          ))}
        </nav>
      )}
    </div>
  );
}

function SidebarContent({
  user,
  items,
  collapsed,
  isConsole,
  onToggleCollapsed,
}: {
  user: UserProfile;
  items: NavItem[];
  collapsed: boolean;
  isConsole: boolean;
  onToggleCollapsed?: () => void;
}) {
  return (
    <>
      <div className={cn('flex items-center gap-3 px-4 py-4', collapsed && 'justify-center px-0')}>
        <BoxLogo />
        {!collapsed && (
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{APP_NAME}</p>
            <p className={cn('truncate text-xs', isConsole ? 'text-console-accent' : 'text-muted-foreground')}>
              {isConsole ? 'Platform console' : (user.tenantName ?? ROLE_LABELS[user.role])}
            </p>
          </div>
        )}
      </div>

      {user.role === 'TENANT_ADMIN' && (
        <div className={cn('px-3 pb-2', collapsed && 'px-2')}>
          <Link
            to="/sell"
            title={collapsed ? 'New sale' : undefined}
            className={cn(
              'flex min-h-10 items-center justify-center gap-2 rounded-lg bg-primary text-sm font-medium text-primary-foreground shadow-sm hover:bg-primary-hover',
            )}
          >
            <ShoppingCart className="size-4" aria-hidden />
            {!collapsed && 'New sale'}
            {collapsed && <span className="sr-only">New sale</span>}
          </Link>
        </div>
      )}

      <nav aria-label="Main" className={cn('flex-1 space-y-0.5 overflow-y-auto px-3 py-2', collapsed && 'px-2')}>
        {items.map(({ to, label, icon: Icon, end, section }) => (
          <Fragment key={to}>
          {section &&
            (collapsed ? (
              <div className="mx-2 my-2 border-t border-border" role="separator" />
            ) : (
              <p className="px-3 pb-1 pt-4 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                {section}
              </p>
            ))}
          <NavLink
            to={to}
            end={end}
            title={collapsed ? label : undefined}
            className={({ isActive }) =>
              cn(
                'flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors',
                collapsed && 'justify-center px-0',
                isConsole
                  ? isActive
                    ? 'bg-console-active text-console-accent'
                    : 'text-console-muted hover:bg-white/5 hover:text-console-foreground'
                  : isActive
                    ? 'bg-primary-soft text-primary-soft-foreground'
                    : 'text-muted-foreground hover:bg-accent hover:text-foreground',
              )
            }
          >
            <Icon className="size-[18px] shrink-0" aria-hidden />
            {collapsed ? <span className="sr-only">{label}</span> : label}
          </NavLink>
          </Fragment>
        ))}
      </nav>

      {onToggleCollapsed && (
        <div className={cn('border-t p-3', isConsole ? 'border-white/10' : 'border-border')}>
          <button
            type="button"
            onClick={onToggleCollapsed}
            aria-label={collapsed ? 'Expand the sidebar' : 'Collapse the sidebar'}
            className={cn(
              'flex min-h-9 w-full items-center gap-2 rounded-lg px-3 text-sm',
              collapsed && 'justify-center px-0',
              isConsole ? 'text-console-muted hover:bg-white/5' : 'text-muted-foreground hover:bg-accent',
            )}
          >
            {collapsed ? <PanelLeftOpen className="size-4" aria-hidden /> : <PanelLeftClose className="size-4" aria-hidden />}
            {!collapsed && 'Collapse'}
          </button>
        </div>
      )}
    </>
  );
}

function TopBar({
  user,
  title,
  showMenuButton,
  onMenu,
  isConsole,
}: {
  user: UserProfile;
  title: string;
  showMenuButton: boolean;
  onMenu: () => void;
  isConsole: boolean;
}) {
  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-border bg-card/90 px-3 backdrop-blur sm:px-6 print:hidden">
      {showMenuButton && (
        <button
          type="button"
          onClick={onMenu}
          aria-label="Open menu"
          className="inline-flex size-10 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent md:hidden"
        >
          <Menu className="size-5" aria-hidden />
        </button>
      )}
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <BusinessMark user={user} />
        {title && (
          <>
            <span aria-hidden className="hidden h-5 w-px bg-border sm:block" />
            <p className="hidden truncate text-sm font-medium text-muted-foreground sm:block">{title}</p>
          </>
        )}
        {isConsole && (
          <span className="hidden items-center gap-1 rounded-full bg-primary-soft px-2 py-0.5 text-xs font-medium text-primary-soft-foreground sm:inline-flex">
            <ShieldCheck className="size-3.5" aria-hidden />
            Platform owner
          </span>
        )}
      </div>
      <ThemeToggle />
      <UserMenu user={user} />
    </header>
  );
}

/** The business's logo (if uploaded) and name; the app name for the platform owner. */
function BusinessMark({ user }: { user: UserProfile }) {
  const hasTenant = Boolean(user.tenantId);
  const logo = useQuery({
    queryKey: businessKeys.logo,
    queryFn: fetchLogoUrl,
    enabled: hasTenant,
    staleTime: 5 * 60_000,
    retry: false,
  });
  const name = user.tenantName ?? APP_NAME;
  return (
    <div className="flex min-w-0 items-center gap-2">
      {logo.data ? (
        <img src={logo.data} alt="" className="size-8 shrink-0 rounded-md object-contain" />
      ) : (
        <span className="md:hidden">
          <BoxLogo width={28} height={28} />
        </span>
      )}
      <span className="truncate text-sm font-semibold text-foreground">{name}</span>
    </div>
  );
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
}

function UserMenu({ user }: { user: UserProfile }) {
  const { logout } = useAuth();
  const role: Role = user.role;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Account: ${user.fullName}`}
        className="flex items-center gap-2 rounded-lg p-1 hover:bg-accent sm:pr-2"
      >
        <span className="flex size-8 items-center justify-center rounded-full bg-primary-soft text-xs font-semibold text-primary-soft-foreground">
          {initials(user.fullName)}
        </span>
        <span className="hidden max-w-32 truncate text-sm font-medium text-foreground lg:block">{user.fullName}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-56">
        <DropdownMenuLabel>
          <span className="block truncate text-sm font-medium text-foreground">{user.fullName}</span>
          <span className="block truncate">{ROLE_LABELS[role]}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuLink to="/profile">
          <UserRound aria-hidden />
          Account
        </DropdownMenuLink>
        <DropdownMenuItem onSelect={() => void logout()}>
          <LogOut aria-hidden />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
