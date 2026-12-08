import type { AuthTokens } from '@/types/api';

const ACCESS_KEY = 'lumenrtc.access';
const REFRESH_KEY = 'lumenrtc.refresh';

/**
 * Thin wrapper around localStorage for JWT access/refresh tokens. Isolated
 * behind this module so the storage mechanism (localStorage vs memory vs
 * httpOnly-cookie-via-backend-proxy) can change later without touching the
 * rest of services/api.
 */
export const tokenStore = {
  get(): AuthTokens | null {
    try {
      const access = localStorage.getItem(ACCESS_KEY);
      const refresh = localStorage.getItem(REFRESH_KEY);
      if (!access || !refresh) return null;
      return { access, refresh };
    } catch {
      return null;
    }
  },

  set(tokens: AuthTokens): void {
    try {
      localStorage.setItem(ACCESS_KEY, tokens.access);
      localStorage.setItem(REFRESH_KEY, tokens.refresh);
    } catch {
      // localStorage unavailable (private mode, quota) — auth simply won't
      // persist across reloads; not fatal for a single session.
    }
  },

  setAccess(access: string): void {
    try {
      localStorage.setItem(ACCESS_KEY, access);
    } catch {
      /* ignore */
    }
  },

  clear(): void {
    try {
      localStorage.removeItem(ACCESS_KEY);
      localStorage.removeItem(REFRESH_KEY);
    } catch {
      /* ignore */
    }
  },
};
