import { http } from '../../lib/api/http';

export const businessKeys = {
  logo: ['business', 'logo'] as const,
};

/** The business logo as an object URL, or null when there is none (204). */
export async function fetchLogoUrl(): Promise<string | null> {
  const response = await http.get<Blob>('/v1/tenant/logo', { responseType: 'blob' });
  if (response.status === 204 || !response.data || response.data.size === 0) {
    return null;
  }
  return URL.createObjectURL(response.data);
}

export async function uploadLogo(file: File): Promise<void> {
  const form = new FormData();
  form.append('file', file);
  // Overrides the client's JSON default so axios sends multipart with a boundary
  await http.put('/v1/tenant/logo', form, { headers: { 'Content-Type': 'multipart/form-data' } });
}

export async function removeLogo(): Promise<void> {
  await http.delete('/v1/tenant/logo');
}

/** Same limits as the server: PNG, JPEG or WebP, at most 256 KB. */
export const LOGO_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
export const LOGO_MAX_BYTES = 256 * 1024;
