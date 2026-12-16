import { http } from '../../lib/api/http';
import type { PageResponse, SmsStatus } from '../admin/api';

export interface SalesPerson {
  id: string;
  fullName: string;
  phone: string;
  email?: string;
  active: boolean;
  mustChangePassword: boolean;
  lastLoginAt?: string;
  createdAt: string;
  lastSmsStatus?: SmsStatus;
  lastSmsError?: string;
}

export interface SalesPersonInput {
  fullName: string;
  phone: string;
  email?: string;
}

export type StaffStatusFilter = 'all' | 'active' | 'inactive';

export const staffKeys = {
  lists: ['sales-persons', 'list'] as const,
  list: (search: string, status: StaffStatusFilter) => ['sales-persons', 'list', search, status] as const,
};

export async function fetchSalesPersons(search: string, status: StaffStatusFilter): Promise<PageResponse<SalesPerson>> {
  const { data } = await http.get<PageResponse<SalesPerson>>('/v1/sales-persons', {
    params: { search: search || undefined, status: status === 'all' ? undefined : status, size: 100 },
  });
  return data;
}

export async function createSalesPerson(input: SalesPersonInput): Promise<SalesPerson> {
  const { data } = await http.post<SalesPerson>('/v1/sales-persons', input);
  return data;
}

export async function updateSalesPerson(id: string, input: SalesPersonInput): Promise<SalesPerson> {
  const { data } = await http.put<SalesPerson>(`/v1/sales-persons/${id}`, input);
  return data;
}

export async function setSalesPersonActive(id: string, active: boolean): Promise<SalesPerson> {
  const { data } = await http.post<SalesPerson>(`/v1/sales-persons/${id}/${active ? 'activate' : 'deactivate'}`);
  return data;
}

export async function resetSalesPersonPassword(id: string): Promise<SalesPerson> {
  const { data } = await http.post<SalesPerson>(`/v1/sales-persons/${id}/reset-password`);
  return data;
}
