import type { ComponentType, SVGProps } from 'react';
import { BoxIcon, BuildingIcon, CartIcon, ChartIcon, HomeIcon, ReceiptIcon, UserIcon, UsersIcon } from '../components/ui/Icons';
import type { Role } from '../lib/auth/types';

export interface NavItem {
  to: string;
  label: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  /** Highlight only on an exact match (for parent paths such as /admin). */
  end?: boolean;
}

/**
 * Navigation per role. Each later phase adds its pages here
 * (tenants, products, stock, sales, sales persons, reports…).
 */
export const NAV_ITEMS: Record<Role, NavItem[]> = {
  SUPER_ADMIN: [
    { to: '/admin', label: 'Overview', icon: HomeIcon, end: true },
    { to: '/admin/tenants', label: 'Tenants', icon: BuildingIcon },
    { to: '/profile', label: 'Profile', icon: UserIcon },
  ],
  TENANT_ADMIN: [
    { to: '/dashboard', label: 'Dashboard', icon: HomeIcon },
    { to: '/purchases', label: 'Purchases', icon: BoxIcon },
    { to: '/stock', label: 'Stock', icon: ChartIcon },
    { to: '/sales', label: 'Sales', icon: ReceiptIcon },
    { to: '/sales-persons', label: 'Staff', icon: UsersIcon },
    { to: '/profile', label: 'Profile', icon: UserIcon },
  ],
  SALES_PERSON: [
    { to: '/sell', label: 'New sale', icon: CartIcon },
    { to: '/my-sales', label: 'My sales', icon: ReceiptIcon },
    { to: '/my-summary', label: 'Summary', icon: ChartIcon },
    { to: '/profile', label: 'Profile', icon: UserIcon },
  ],
};
