import {
  BarChart3,
  Building2,
  Gauge,
  HandCoins,
  Landmark,
  Scale,
  TrendingUp,
  Wallet,
  LayoutDashboard,
  Package,
  ReceiptText,
  ShoppingCart,
  Truck,
  UserRound,
  Users,
  Warehouse,
  type LucideIcon,
} from 'lucide-react';
import type { Role } from '../lib/auth/types';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Highlight only on an exact match (for parent paths such as /admin). */
  end?: boolean;
  /** Starts a new group in the sidebar with this heading. */
  section?: string;
}

/** The sidebar (and, for sales persons, the bottom bar) per role. */
export const NAV_ITEMS: Record<Role, NavItem[]> = {
  SUPER_ADMIN: [
    { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
    { to: '/admin/tenants', label: 'Tenants', icon: Building2 },
  ],
  TENANT_ADMIN: [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/sales', label: 'Sales', icon: ReceiptText },
    { to: '/debtors', label: 'Receivables', icon: HandCoins },
    { to: '/purchases', label: 'Purchases', icon: Package },
    { to: '/payables', label: 'Payables', icon: Truck },
    { to: '/inventory', label: 'Inventory', icon: Warehouse },
    { to: '/sales-persons', label: 'Staff', icon: Users },
    { to: '/expenses', label: 'Expenses', icon: Wallet, section: 'Finance' },
    { to: '/capital-loans', label: 'Capital & loans', icon: Landmark },
    { to: '/reports/profit-loss', label: 'Profit & loss', icon: TrendingUp },
    { to: '/reports/balance-sheet', label: 'Balance sheet', icon: Scale },
    { to: '/reports/ratios', label: 'Ratios', icon: Gauge },
  ],
  SALES_PERSON: [
    { to: '/sell', label: 'Sell', icon: ShoppingCart },
    { to: '/my-sales', label: 'My sales', icon: ReceiptText },
    { to: '/debtors', label: 'Receivables', icon: HandCoins },
    { to: '/my-summary', label: 'Summary', icon: BarChart3 },
    { to: '/profile', label: 'Account', icon: UserRound },
  ],
};

/** Titles for pages that are not in the menu, by path prefix. */
const EXTRA_TITLES: [string, string][] = [
  ['/sell', 'New sale'],
  ['/products', 'Product'],
  ['/profile', 'Account'],
  ['/design', 'Style guide'],
  ['/accounting/opening-balances', 'Opening balances'],
];

/** The section title shown in the top bar for a path. */
export function sectionTitle(role: Role, pathname: string): string {
  const candidates: [string, string][] = [
    ...NAV_ITEMS[role].map((item): [string, string] => [item.to, item.label]),
    ...EXTRA_TITLES,
  ];
  let best: [string, string] | undefined;
  for (const candidate of candidates) {
    const [path] = candidate;
    if ((pathname === path || pathname.startsWith(`${path}/`)) && (!best || path.length > best[0].length)) {
      best = candidate;
    }
  }
  return best?.[1] ?? '';
}
