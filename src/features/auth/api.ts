import { http } from '../../lib/api/http';
import type { AuthResponse, UserProfile } from '../../lib/auth/types';

export async function login(identifier: string, password: string): Promise<AuthResponse> {
  const { data } = await http.post<AuthResponse>(
    '/v1/auth/login',
    { identifier, password },
    { skipAuthRefresh: true },
  );
  return data;
}

export async function logout(): Promise<void> {
  await http.post('/v1/auth/logout', undefined, { skipAuthRefresh: true });
}

export async function fetchMe(): Promise<UserProfile> {
  const { data } = await http.get<UserProfile>('/v1/auth/me');
  return data;
}

export async function changePassword(currentPassword: string, newPassword: string): Promise<AuthResponse> {
  const { data } = await http.post<AuthResponse>('/v1/auth/change-password', { currentPassword, newPassword });
  return data;
}
