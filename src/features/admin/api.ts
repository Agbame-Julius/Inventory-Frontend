import { http } from '../../lib/api/http';

export type SmsStatus = 'PENDING' | 'SENT' | 'FAILED';

export interface PageResponse<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface PlatformOverview {
  totalTenants: number;
  activeTenants: number;
  inactiveTenants: number;
  totalUsers: number;
  activeUsers: number;
  tenantAdmins: number;
  salesPersons: number;
  failedCredentialSms: number;
}

export interface TenantSummary {
  id: string;
  name: string;
  contactPersonName: string;
  contactPhone: string;
  active: boolean;
  createdAt: string;
  userCount: number;
  adminName?: string;
  adminPhone?: string;
  credentialsSmsStatus?: SmsStatus;
}

export interface SmsDelivery {
  status: SmsStatus;
  purpose: string;
  attempts: number;
  createdAt: string;
  sentAt?: string;
  error?: string;
}

export interface TenantDetail {
  id: string;
  name: string;
  address: string;
  contactPersonName: string;
  contactPhone: string;
  contactEmail: string;
  timezone: string;
  currencyCode: string;
  active: boolean;
  deactivatedAt?: string;
  createdAt: string;
  userCount: number;
  activeUserCount: number;
  admin?: {
    id: string;
    fullName: string;
    phone: string;
    email?: string;
    active: boolean;
    mustChangePassword: boolean;
    lastLoginAt?: string;
    lastSms?: SmsDelivery;
  };
}

export interface CreateTenantInput {
  businessName: string;
  businessAddress: string;
  contactPersonName: string;
  contactPhone: string;
  contactEmail: string;
  adminName: string;
  adminPhone: string;
  adminEmail?: string;
  timezone?: string;
  currencyCode?: string;
}

export type TenantStatusFilter = 'all' | 'active' | 'inactive';

export interface TenantListParams {
  search: string;
  status: TenantStatusFilter;
  page: number;
  size: number;
}

export const adminKeys = {
  overview: ['admin', 'overview'] as const,
  /** Prefix of every tenant list query (not the detail queries). */
  tenantLists: ['admin', 'tenants', 'list'] as const,
  tenantList: (params: TenantListParams) => ['admin', 'tenants', 'list', params] as const,
  tenant: (id: string) => ['admin', 'tenants', 'detail', id] as const,
};

export async function fetchOverview(): Promise<PlatformOverview> {
  const { data } = await http.get<PlatformOverview>('/v1/admin/overview');
  return data;
}

export async function fetchTenants(params: TenantListParams): Promise<PageResponse<TenantSummary>> {
  const { data } = await http.get<PageResponse<TenantSummary>>('/v1/admin/tenants', {
    params: {
      search: params.search || undefined,
      status: params.status === 'all' ? undefined : params.status,
      page: params.page,
      size: params.size,
    },
  });
  return data;
}

export async function fetchTenant(id: string): Promise<TenantDetail> {
  const { data } = await http.get<TenantDetail>(`/v1/admin/tenants/${id}`);
  return data;
}

export async function createTenant(input: CreateTenantInput): Promise<TenantDetail> {
  const { data } = await http.post<TenantDetail>('/v1/admin/tenants', input);
  return data;
}

export async function setTenantActive(id: string, active: boolean): Promise<TenantDetail> {
  const { data } = await http.post<TenantDetail>(`/v1/admin/tenants/${id}/${active ? 'activate' : 'deactivate'}`);
  return data;
}

export async function resendCredentials(id: string): Promise<TenantDetail> {
  const { data } = await http.post<TenantDetail>(`/v1/admin/tenants/${id}/resend-credentials`);
  return data;
}
