import axios, { AxiosError } from 'axios';
import { sessionEvents } from '../auth/sessionEvents';
import { tokenStore } from '../auth/tokenStore';
import type { AuthResponse } from '../auth/types';

declare module 'axios' {
  interface AxiosRequestConfig {
    /** Do not try to refresh the session when this request gets a 401. */
    skipAuthRefresh?: boolean;
    /** Internal: set once a request has been retried after a refresh. */
    _retried?: boolean;
  }
}

/** Shape of the backend's standard JSON error body. */
export interface ApiErrorBody {
  status: number;
  error: string;
  code?: string;
  message: string;
  path?: string;
  timestamp?: string;
  fieldErrors?: Record<string, string>;
}

/** Normalised error thrown by every API call. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fieldErrors: Record<string, string>;

  constructor(status: number, message: string, code = 'UNKNOWN', fieldErrors: Record<string, string> = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

export const API_BASE_URL: string = import.meta.env.VITE_API_BASE_URL ?? '/api';

export const http = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15_000,
  // Sends the HttpOnly refresh cookie (it is only ever sent to /api/v1/auth/*).
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
});

export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) {
    return error;
  }
  if (error instanceof AxiosError) {
    if (!error.response) {
      return new ApiError(0, 'Cannot reach the server. Check your connection and try again.', 'NETWORK_ERROR');
    }
    const body = error.response.data as Partial<ApiErrorBody> | undefined;
    return new ApiError(
      error.response.status,
      body?.message || `Request failed with status ${error.response.status}`,
      body?.code ?? 'UNKNOWN',
      body?.fieldErrors ?? {},
    );
  }
  return new ApiError(0, error instanceof Error ? error.message : 'Unexpected error');
}

// ---------------------------------------------------------------- session refresh

let refreshInFlight: Promise<AuthResponse> | null = null;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function requestNewSession(attempt: number): Promise<AuthResponse> {
  try {
    const { data } = await http.post<AuthResponse>('/v1/auth/refresh', undefined, { skipAuthRefresh: true });
    tokenStore.set(data.accessToken);
    sessionEvents.emit({ type: 'refreshed', session: data });
    return data;
  } catch (error) {
    const apiError = toApiError(error);
    // Another tab rotated the cookie a moment ago; the browser now holds the new one.
    if (apiError.code === 'REFRESH_TOKEN_ROTATED' && attempt === 0) {
      await wait(250);
      return requestNewSession(1);
    }
    throw apiError;
  }
}

/**
 * Gets a new access token from the refresh cookie. Concurrent callers share
 * one request: the server rotates the cookie on every refresh, so two
 * parallel refreshes would look like token theft.
 */
export function refreshSession(): Promise<AuthResponse> {
  if (!refreshInFlight) {
    refreshInFlight = requestNewSession(0).finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

// ---------------------------------------------------------------- interceptors

http.interceptors.request.use((config) => {
  const token = tokenStore.get();
  if (token && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

http.interceptors.response.use(
  (response) => response,
  async (error: unknown) => {
    if (
      error instanceof AxiosError &&
      error.response?.status === 401 &&
      error.config &&
      !error.config.skipAuthRefresh &&
      !error.config._retried &&
      error.config.headers?.Authorization
    ) {
      const original = error.config;
      original._retried = true;
      try {
        const session = await refreshSession();
        original.headers.Authorization = `Bearer ${session.accessToken}`;
        return await http.request(original);
      } catch (retryError) {
        if (retryError instanceof ApiError && retryError.status !== 401) {
          throw retryError;
        }
        tokenStore.clear();
        sessionEvents.emit({ type: 'expired' });
        throw toApiError(error);
      }
    }

    const apiError = toApiError(error);
    if (apiError.status === 403 && apiError.code === 'PASSWORD_CHANGE_REQUIRED') {
      sessionEvents.emit({ type: 'password-change-required' });
    }
    throw apiError;
  },
);
