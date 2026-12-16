import { AxiosError, AxiosHeaders, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sessionEvents, type SessionEvent } from '../auth/sessionEvents';
import { tokenStore } from '../auth/tokenStore';
import { ApiError, http } from './http';

type Handler = (config: InternalAxiosRequestConfig) => { status: number; data: unknown };

function useFakeServer(handler: Handler) {
  http.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
    const { status, data } = handler(config);
    const response: AxiosResponse = { status, statusText: '', data, headers: {}, config };
    if (status >= 400) {
      throw new AxiosError(`HTTP ${status}`, 'ERR_BAD_RESPONSE', config, null, response);
    }
    return response;
  };
}

const authHeader = (config: InternalAxiosRequestConfig) =>
  AxiosHeaders.from(config.headers).get('Authorization') as string | undefined;

const session = (token: string) => ({
  accessToken: token,
  tokenType: 'Bearer',
  expiresIn: 900,
  user: { id: 'u', fullName: 'Ama', role: 'TENANT_ADMIN', mustChangePassword: false },
});

describe('http client session handling', () => {
  const events: SessionEvent[] = [];
  let unsubscribe: () => void;

  beforeEach(() => {
    events.length = 0;
    unsubscribe = sessionEvents.subscribe((e) => events.push(e));
    tokenStore.set('old-token');
  });

  afterEach(() => {
    unsubscribe();
    tokenStore.clear();
  });

  it('refreshes once for concurrent 401s and retries each request with the new token', async () => {
    let refreshCalls = 0;
    useFakeServer((config) => {
      if (config.url === '/v1/auth/refresh') {
        refreshCalls += 1;
        return { status: 200, data: session('new-token') };
      }
      return authHeader(config) === 'Bearer new-token'
        ? { status: 200, data: { ok: config.url } }
        : { status: 401, data: { status: 401, code: 'TOKEN_INVALID', message: 'expired' } };
    });

    const [a, b] = await Promise.all([http.get('/v1/a'), http.get('/v1/b')]);

    expect(a.data).toEqual({ ok: '/v1/a' });
    expect(b.data).toEqual({ ok: '/v1/b' });
    expect(refreshCalls).toBe(1);
    expect(tokenStore.get()).toBe('new-token');
    expect(events.some((e) => e.type === 'refreshed')).toBe(true);
  });

  it('ends the session when the refresh token is rejected', async () => {
    useFakeServer((config) =>
      config.url === '/v1/auth/refresh'
        ? { status: 401, data: { status: 401, code: 'REFRESH_TOKEN_INVALID', message: 'Session expired' } }
        : { status: 401, data: { status: 401, code: 'TOKEN_INVALID', message: 'expired' } },
    );

    await expect(http.get('/v1/a')).rejects.toBeInstanceOf(ApiError);
    expect(tokenStore.get()).toBeNull();
    expect(events).toContainEqual({ type: 'expired' });
  });

  it('retries the refresh once when another tab rotated the cookie first', async () => {
    let refreshCalls = 0;
    useFakeServer((config) => {
      if (config.url === '/v1/auth/refresh') {
        refreshCalls += 1;
        return refreshCalls === 1
          ? { status: 401, data: { status: 401, code: 'REFRESH_TOKEN_ROTATED', message: 'rotated' } }
          : { status: 200, data: session('new-token') };
      }
      return authHeader(config) === 'Bearer new-token'
        ? { status: 200, data: 'ok' }
        : { status: 401, data: { status: 401, code: 'TOKEN_INVALID', message: 'expired' } };
    });

    await expect(http.get('/v1/a')).resolves.toMatchObject({ data: 'ok' });
    expect(refreshCalls).toBe(2);
  });

  it('turns error bodies into ApiError and flags a required password change', async () => {
    useFakeServer(() => ({
      status: 403,
      data: { status: 403, code: 'PASSWORD_CHANGE_REQUIRED', message: 'Change your password' },
    }));

    const error = await http.get('/v1/a').catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).code).toBe('PASSWORD_CHANGE_REQUIRED');
    expect(events).toContainEqual({ type: 'password-change-required' });
  });

  it('does not try to refresh anonymous requests', async () => {
    tokenStore.clear();
    const handler = vi.fn<Handler>(() => ({ status: 401, data: { status: 401, code: 'UNAUTHENTICATED', message: 'no' } }));
    useFakeServer(handler);

    await expect(http.get('/v1/a')).rejects.toMatchObject({ status: 401 });
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
