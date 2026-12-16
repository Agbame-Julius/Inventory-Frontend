/**
 * The access token lives only in memory: never in localStorage or a
 * readable cookie, so injected scripts cannot lift it from storage. After a
 * page reload it is recovered from the HttpOnly refresh cookie.
 */
let accessToken: string | null = null;

export const tokenStore = {
  get(): string | null {
    return accessToken;
  },
  set(token: string): void {
    accessToken = token;
  },
  clear(): void {
    accessToken = null;
  },
};
