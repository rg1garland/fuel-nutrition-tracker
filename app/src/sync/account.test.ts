import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EMPTY_SYNC, type SyncData } from '../core/sync';
import type { Food, LogEntry } from '../core/types';

const h = vi.hoisted(() => {
  class ApiError extends Error {
    constructor(message: string, public status: number) { super(message); }
  }
  return {
    ApiError,
    disk: new Map<string, string>(),
    token: { value: null as string | null },
    online: { value: true },
    /** One stored copy per account; the token is the account id. */
    server: new Map<string, { version: number; data: unknown }>(),
    gate: { value: null as Promise<void> | null },
  };
});

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => h.disk.get(k) ?? null,
    setItem: async (k: string, v: string) => void h.disk.set(k, v),
    removeItem: async (k: string) => void h.disk.delete(k),
    getAllKeys: async () => [...h.disk.keys()],
  },
}));
vi.mock('../lib/tokenStore', () => ({ loadToken: async () => h.token.value, saveToken: async (t: string | null) => { h.token.value = t; } }));
vi.mock('../lib/accountApi', () => {
  const net = () => { if (!h.online.value) throw new h.ApiError("Can't reach the server.", 0); };
  const copy = (id: string) => h.server.get(id) ?? { version: 0, data: null };
  const user = (id: string) => ({ id, email: `${id}@test` });
  return {
    ApiError: h.ApiError,
    accountApi: {
      login: async (email: string) => { net(); const id = email.split('@')[0]!; return { token: id, user: user(id), plan: 'free' }; },
      me: async (t: string) => { net(); return { user: user(t), plan: 'free', consents: {} }; },
      logout: async () => net(),
      getSync: async (t: string) => { net(); await h.gate.value; return structuredClone(copy(t)); },
      putSync: async (t: string, base: number, data: unknown) => {
        net();
        const c = copy(t);
        if (c.version !== base) return { ok: false };
        h.server.set(t, { version: base + 1, data: structuredClone(data) });
        return { ok: true, version: base + 1 };
      },
    },
  };
});

const food: Food = { id: 'usda:1', source: 'usda', name: 'Oats', servings: [{ label: '100 g', grams: 100 }], per100g: { calories: 379 } };
const entry = (id: string): LogEntry => ({ id, date: '2026-12-01', slot: 'lunch', foodId: 'usda:1', grams: 50, loggedAt: 1 });
const stored = (id: string) => (h.server.get(id)?.data as SyncData | undefined)?.entries.map((e) => e.id).sort();

/** A fresh app start on the same device: new modules, same disk. */
async function boot() {
  vi.resetModules();
  const { useStore } = await import('../store');
  const { useAccount } = await import('./index');
  await vi.waitFor(() => expect(useStore.persist.hasHydrated()).toBe(true));
  return { useStore, account: () => useAccount.getState(), ids: () => useStore.getState().entries.map((e) => e.id).sort() };
}

beforeEach(() => {
  h.disk.clear();
  h.server.clear();
  h.token.value = null;
  h.online.value = true;
  h.gate.value = null;
});

describe('clearing a device', () => {
  it('leaves the account copy alone, and signing in again brings it back', async () => {
    const a = await boot();
    a.useStore.setState({ foods: { 'usda:1': food }, entries: [entry('e1')] });
    await a.account().signIn('ann@test', 'pw');
    expect(stored('ann')).toEqual(['e1']);
    await a.account().clearDevice();
    expect(a.account().token).toBeNull();
    expect(a.ids()).toEqual([]);
    await a.account().syncNow();
    expect(stored('ann')).toEqual(['e1']);
    await a.account().signIn('ann@test', 'pw');
    expect(a.ids()).toEqual(['e1']);
    expect(stored('ann')).toEqual(['e1']);
  });

  it('is safe after signing out first', async () => {
    const a = await boot();
    a.useStore.setState({ foods: { 'usda:1': food }, entries: [entry('e1')] });
    await a.account().signIn('ann@test', 'pw');
    await a.account().signOut();
    await a.account().clearDevice();
    await a.account().signIn('ann@test', 'pw');
    expect(stored('ann')).toEqual(['e1']);
    expect(a.ids()).toEqual(['e1']);
  });

  it('is not undone or uploaded by a sync that was already running', async () => {
    const a = await boot();
    a.useStore.setState({ foods: { 'usda:1': food }, entries: [entry('e1')] });
    await a.account().signIn('ann@test', 'pw');
    let release = () => {};
    h.gate.value = new Promise((r) => { release = r; });
    const running = a.account().syncNow();
    await a.account().clearDevice();
    release();
    await running;
    expect(a.ids()).toEqual([]);
    expect(stored('ann')).toEqual(['e1']);
    expect([...h.disk.keys()].filter((k) => k.startsWith('fuel-sync-base'))).toEqual([]);
  });
});

describe('deleting everywhere', () => {
  it('empties the account copy and this device, and stays signed in', async () => {
    const a = await boot();
    a.useStore.setState({ foods: { 'usda:1': food }, entries: [entry('e1')] });
    await a.account().signIn('ann@test', 'pw');
    await a.account().deleteEverywhere();
    expect(stored('ann')).toEqual([]);
    expect(a.ids()).toEqual([]);
    expect(a.account().token).toBe('ann');
    await a.account().syncNow();
    expect(stored('ann')).toEqual([]);
  });
  it('changes nothing on this device when the server cannot be reached', async () => {
    const a = await boot();
    a.useStore.setState({ foods: { 'usda:1': food }, entries: [entry('e1')] });
    await a.account().signIn('ann@test', 'pw');
    h.online.value = false;
    await expect(a.account().deleteEverywhere()).rejects.toThrow(/reach/);
    expect(a.ids()).toEqual(['e1']);
  });
});

describe('a different account on the same device', () => {
  async function annThenBob() {
    h.server.set('bob', { version: 3, data: { ...EMPTY_SYNC, foods: { 'usda:1': food }, entries: [entry('b1')] } });
    const a = await boot();
    a.useStore.setState({ foods: { 'usda:1': food }, entries: [entry('a1')] });
    await a.account().signIn('ann@test', 'pw');
    await a.account().signOut();
    await a.account().signIn('bob@test', 'pw');
    return a;
  }
  it('syncs nothing until the person chooses, even after a restart', async () => {
    const a = await annThenBob();
    expect(a.account().otherOwner).toBe(true);
    await a.account().syncNow();
    expect(stored('bob')).toEqual(['b1']);
    await vi.waitFor(() => expect(h.disk.get('fuel-data-v1')).toContain('a1'));
    const again = await boot();
    await again.account().init();
    await again.account().syncNow();
    expect(again.account().otherOwner).toBe(true);
    expect(stored('bob')).toEqual(['b1']);
  });
  it('clear: only the new account\'s data is left', async () => {
    const a = await annThenBob();
    await a.account().resolveOwner('clear');
    expect(a.ids()).toEqual(['b1']);
    expect(stored('bob')).toEqual(['b1']);
    expect(stored('ann')).toEqual(['a1']);
  });
  it('merge: adds the two together', async () => {
    const a = await annThenBob();
    await a.account().resolveOwner('merge');
    expect(stored('bob')).toEqual(['a1', 'b1']);
  });
  it('does not ask on the first sign-in, or for the same account again', async () => {
    const a = await boot();
    a.useStore.setState({ foods: { 'usda:1': food }, entries: [entry('a1')] });
    await a.account().signIn('ann@test', 'pw');
    expect(a.account().otherOwner).toBe(false);
    await a.account().signOut();
    await a.account().signIn('ann@test', 'pw');
    expect(a.account().otherOwner).toBe(false);
    expect(stored('ann')).toEqual(['a1']);
  });
});

describe('starting offline', () => {
  it.each([['with a remembered account', false], ['on an install that never recorded one', true]])('syncs once the connection returns, %s', async (_name, legacy) => {
    const a = await boot();
    await a.account().signIn('ann@test', 'pw');
    if (legacy) { h.disk.delete('fuel-session-user-v1'); h.disk.delete('fuel-data-owner-v1'); }
    h.online.value = false;
    const b = await boot();
    await b.account().init();
    b.useStore.setState({ foods: { 'usda:1': food }, entries: [entry('late')] });
    await b.account().syncNow();
    expect(b.account().error).toBeTruthy();
    h.online.value = true;
    await b.account().syncNow();
    expect(stored('ann')).toEqual(['late']);
    expect(b.account().error).toBeNull();
  });
});
