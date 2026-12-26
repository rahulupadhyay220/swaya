import type { AuthUser } from '@/store/uiSlice';

export const TOKEN_KEY = 'swaya_access_token';

export function getStoredToken(): string | null {
  try {
    const token = localStorage.getItem(TOKEN_KEY);
    if (!token || token === 'demo-jwt-token') {
      localStorage.removeItem(TOKEN_KEY);
      return null;
    }
    return token;
  } catch {
    return null;
  }
}

export function setStoredToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearStoredToken(): void {
  localStorage.removeItem(TOKEN_KEY);
}

export interface AuthResponse {
  token: string;
  user: AuthUser;
}

function extractErrorMessage(body: unknown, fallback: string): string {
  if (!body || typeof body !== 'object') return fallback;
  const err = (body as { error?: unknown }).error;
  if (typeof err === 'string') return err;
  if (err && typeof err === 'object') {
    const fieldErrors = (err as { fieldErrors?: Record<string, string[]> }).fieldErrors;
    if (fieldErrors) {
      const first = Object.entries(fieldErrors).find(([, msgs]) => Array.isArray(msgs) && msgs.length > 0);
      if (first) return `${first[0]}: ${first[1][0]}`;
    }
  }
  return fallback;
}

export async function loginRequest(identifier: string, password: string): Promise<AuthResponse> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier, password }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(extractErrorMessage(data, 'Invalid username/email or password'));
  }
  return data as AuthResponse;
}

export async function registerRequest(payload: {
  username: string;
  fullName: string;
  email: string;
  password: string;
}): Promise<AuthResponse> {
  const res = await fetch('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(extractErrorMessage(data, 'Could not create account'));
  }
  return data as AuthResponse;
}

export async function fetchMeRequest(): Promise<{ user: AuthUser }> {
  return apiFetch<{ user: AuthUser }>('/api/auth/me');
}

export async function logoutRequest(): Promise<void> {
  const token = getStoredToken();
  if (!token) return;
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    // Best-effort server logout
  }
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  if (!token) {
    throw new Error('Authentication required');
  }

  const res = await fetch(path, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...init.headers,
    },
  });

  if (res.status === 401) {
    clearStoredToken();
    throw new Error('Session expired. Please sign in again.');
  }

  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(extractErrorMessage(data, `API ${res.status}`));
  }
  return (await res.json()) as T;
}
