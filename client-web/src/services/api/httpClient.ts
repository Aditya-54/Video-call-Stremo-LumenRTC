import { API_BASE_URL } from './config';
import { tokenStore } from './tokenStore';
import { ApiError, type ApiErrorBody } from '@/types/api';

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  auth?: boolean; // defaults to true
  /** Internal: prevents infinite refresh loops. */
  _isRetry?: boolean;
}

let refreshInFlight: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  const tokens = tokenStore.get();
  if (!tokens?.refresh) return null;

  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/auth/refresh/`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refresh: tokens.refresh }),
        });
        if (!res.ok) {
          tokenStore.clear();
          return null;
        }
        const data = (await res.json()) as { access: string };
        tokenStore.setAccess(data.access);
        return data.access;
      } catch {
        return null;
      } finally {
        refreshInFlight = null;
      }
    })();
  }
  return refreshInFlight;
}

/**
 * Typed fetch wrapper for every REST endpoint in docs/protocol-contract.md.
 * - Attaches `Authorization: Bearer <access>` automatically unless
 *   `auth: false` is passed (e.g. /auth/login, /auth/guest, /health).
 * - On a 401, attempts exactly one silent refresh-and-retry using
 *   `/api/auth/refresh/`, then gives up (caller should route to a login/
 *   guest screen).
 * - Parses the contract's `{error: {code, message}}` shape into ApiError.
 */
export async function apiRequest<TResponse>(path: string, options: RequestOptions = {}): Promise<TResponse> {
  const { method = 'GET', body, auth = true, _isRetry = false } = options;

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (auth) {
    const tokens = tokenStore.get();
    if (tokens?.access) headers.Authorization = `Bearer ${tokens.access}`;
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (res.status === 401 && auth && !_isRetry) {
    const newAccess = await refreshAccessToken();
    if (newAccess) {
      return apiRequest<TResponse>(path, { ...options, _isRetry: true });
    }
  }

  if (res.status === 204 || res.status === 202) {
    return undefined as TResponse;
  }

  let json: unknown = null;
  try {
    json = await res.json();
  } catch {
    // empty/non-JSON body
  }

  if (!res.ok) {
    const errBody = json as ApiErrorBody | null;
    throw new ApiError(
      res.status,
      errBody?.error?.code ?? 'UNKNOWN_ERROR',
      errBody?.error?.message ?? res.statusText ?? 'Request failed',
    );
  }

  return json as TResponse;
}
