export type Role = 'SUPER_ADMIN' | 'TENANT_ADMIN' | 'SALES_PERSON';

export interface UserProfile {
  id: string;
  fullName: string;
  email?: string;
  phone?: string;
  role: Role;
  mustChangePassword: boolean;
  tenantId?: string;
  tenantName?: string;
  tenantTimezone?: string;
  currencyCode?: string;
}

export interface AuthResponse {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  user: UserProfile;
}

export const ROLE_LABELS: Record<Role, string> = {
  SUPER_ADMIN: 'Platform owner',
  TENANT_ADMIN: 'Administrator',
  SALES_PERSON: 'Sales',
};

/** Where each role lands after signing in. */
export function roleHome(role: Role): string {
  switch (role) {
    case 'SUPER_ADMIN':
      return '/admin';
    case 'TENANT_ADMIN':
      return '/dashboard';
    case 'SALES_PERSON':
      return '/sell';
  }
}
