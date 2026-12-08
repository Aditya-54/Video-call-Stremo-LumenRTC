import { useCallback, useEffect, useState } from 'react';
import { getCurrentUser, loginAsGuest, logout as apiLogout, tokenStore } from '@/services/api';
import type { ApiUser } from '@/types/api';

export interface UseAuthResult {
  user: ApiUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  error: string | null;
  continueAsGuest: () => Promise<ApiUser | null>;
  logout: () => Promise<void>;
}

/** Bootstraps auth on mount: if a token is already stored, fetches
 * `/api/auth/me/`; otherwise leaves the caller to explicitly call
 * continueAsGuest() (the product's primary entry point per the guest-first
 * model in protocol-contract.md). */
export function useAuth(): UseAuthResult {
  const [user, setUser] = useState<ApiUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      if (!tokenStore.get()) {
        setIsLoading(false);
        return;
      }
      try {
        const me = await getCurrentUser();
        if (!cancelled) setUser(me);
      } catch {
        tokenStore.clear();
        if (!cancelled) setUser(null);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, []);

  const continueAsGuest = useCallback(async () => {
    setError(null);
    try {
      const res = await loginAsGuest();
      setUser(res.user);
      return res.user;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start a guest session.');
      return null;
    }
  }, []);

  const logout = useCallback(async () => {
    await apiLogout();
    setUser(null);
  }, []);

  return { user, isLoading, isAuthenticated: user !== null, error, continueAsGuest, logout };
}
