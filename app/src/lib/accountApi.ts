import type { Plan } from '../core/plans';
import { POLICY_VERSION } from '../core/policy';
import type { SyncData } from '../core/sync';
import { API_URL } from './config';

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

export interface AccountInfo {
  user: { id: string; email: string };
  plan: Plan;
}

async function call<T>(method: string, path: string, opts: { token?: string | null; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}) },
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    throw new ApiError("Can't reach the server. Check your connection and try again.", 0);
  }
  const text = await res.text();
  let json: unknown = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* leave null */ }
  if (!res.ok) {
    const msg = (json as { error?: string } | null)?.error ?? 'Something went wrong. Try again.';
    const err = new ApiError(msg, res.status);
    (err as ApiError & { body?: unknown }).body = json;
    throw err;
  }
  return json as T;
}

export const accountApi = {
  register: (email: string, password: string) =>
    call<AccountInfo & { token: string }>('POST', '/api/auth/register', { body: { email, password, ageConfirmed: true, policyVersion: POLICY_VERSION } }),
  login: (email: string, password: string) => call<AccountInfo & { token: string }>('POST', '/api/auth/login', { body: { email, password } }),
  logout: (token: string) => call<{ ok: true }>('POST', '/api/auth/logout', { token }),
  forgot: (email: string) => call<{ ok: true }>('POST', '/api/auth/forgot', { body: { email } }),
  reset: (token: string, password: string) => call<{ ok: true }>('POST', '/api/auth/reset', { body: { token, password } }),
  me: (token: string) => call<AccountInfo & { consents: Record<string, boolean>; policyVersion: string }>('GET', '/api/account', { token }),
  remove: (token: string, password: string) => call<{ ok: true }>('DELETE', '/api/account', { token, body: { password } }),
  exportAll: (token: string) => call<unknown>('GET', '/api/account/export', { token }),
  consents: (token: string) => call<{ consents: Record<string, boolean> }>('GET', '/api/consents', { token }),
  setConsent: (token: string, kind: string, granted: boolean) =>
    call<{ consents: Record<string, boolean> }>('POST', '/api/consents', { token, body: { kind, granted, policyVersion: POLICY_VERSION } }),
  getSync: (token: string) => call<{ version: number; data: unknown }>('GET', '/api/sync', { token }),
  async putSync(token: string, baseVersion: number, data: SyncData): Promise<{ ok: true; version: number } | { ok: false }> {
    try {
      const r = await call<{ ok: true; version: number }>('PUT', '/api/sync', { token, body: { baseVersion, data } });
      return { ok: true, version: r.version };
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) return { ok: false };
      throw e;
    }
  },
  checkout: (token: string, plan: 'pro' | 'athlete') => call<{ url: string }>('POST', '/api/billing/checkout', { token, body: { plan } }),
  portal: (token: string) => call<{ url: string }>('POST', '/api/billing/portal', { token }),
};
