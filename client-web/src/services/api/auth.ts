import { apiRequest } from './httpClient';
import { tokenStore } from './tokenStore';
import type { ApiUser, AuthResponse } from '@/types/api';

export async function register(username: string, password: string): Promise<AuthResponse> {
  const res = await apiRequest<AuthResponse>('/auth/register/', {
    method: 'POST',
    auth: false,
    body: { username, password },
  });
  tokenStore.set(res);
  return res;
}

export async function loginAsGuest(): Promise<AuthResponse> {
  const res = await apiRequest<AuthResponse>('/auth/guest/', {
    method: 'POST',
    auth: false,
    body: {},
  });
  tokenStore.set(res);
  return res;
}

export async function login(username: string, password: string): Promise<AuthResponse> {
  const res = await apiRequest<AuthResponse>('/auth/login/', {
    method: 'POST',
    auth: false,
    body: { username, password },
  });
  tokenStore.set(res);
  return res;
}

export async function logout(): Promise<void> {
  const tokens = tokenStore.get();
  try {
    if (tokens?.refresh) {
      await apiRequest<void>('/auth/logout/', { method: 'POST', body: { refresh: tokens.refresh } });
    }
  } finally {
    tokenStore.clear();
  }
}

export async function getCurrentUser(): Promise<ApiUser> {
  return apiRequest<ApiUser>('/auth/me/');
}

export function isAuthenticated(): boolean {
  return tokenStore.get() !== null;
}
