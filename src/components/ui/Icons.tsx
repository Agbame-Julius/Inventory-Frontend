import type { SVGProps } from 'react';

/**
 * The app mark: a box in the primary colour. Other icons come from
 * lucide-react (imported where they are used).
 */
export const BoxLogo = (p: SVGProps<SVGSVGElement>) => (
  <svg width={28} height={28} viewBox="0 0 32 32" aria-hidden {...p}>
    <rect width="32" height="32" rx="8" fill="var(--primary)" />
    <path d="M8 12l8-4 8 4v9l-8 4-8-4z" fill="none" stroke="var(--primary-foreground)" strokeWidth="2" strokeLinejoin="round" />
    <path d="M8 12l8 4 8-4M16 16v9" fill="none" stroke="var(--primary-foreground)" strokeWidth="2" strokeLinejoin="round" />
  </svg>
);

export {
  Plus as PlusIcon,
  LogOut as LogoutIcon,
  House as HomeIcon,
  User as UserIcon,
  Building2 as BuildingIcon,
  Package as BoxIcon,
  BarChart3 as ChartIcon,
  ShoppingCart as CartIcon,
  ReceiptText as ReceiptIcon,
  Users as UsersIcon,
} from 'lucide-react';
