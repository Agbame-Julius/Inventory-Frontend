import { http } from '../../lib/api/http';

export interface PingResponse {
  status: string;
  service: string;
  version: string;
  serverTime: string;
}

export async function fetchPing(): Promise<PingResponse> {
  const { data } = await http.get<PingResponse>('/v1/public/ping');
  return data;
}
