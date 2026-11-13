import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import type { Plan } from '../core/plans';
import type { SyncData } from '../core/sync';
import { accountApi, ApiError } from '../lib/accountApi';
import { usePlanStore } from '../lib/plan';
import { loadToken, saveToken } from '../lib/tokenStore';
import { useStore } from '../store';
import { syncOnce, type BaseRecord } from './engine';

const BASE_KEY = (userId: string) => `fuel-sync-base-v1:${userId}`;

export function pickSyncData(s: ReturnType<typeof useStore.getState>): SyncData {
  return { foods: s.foods, entries: s.entries, meals: s.meals, favorites: s.favorites, targets: s.targets, profile: s.profile, priorityNutrients: s.priorityNutrients, workouts: s.workouts, trainingPlan: s.trainingPlan, races: s.races, checkIns: s.checkIns };
}

interface AccountState {
  ready: boolean;
  token: string | null;
  email: string | null;
  userId: string | null;
  consents: Record<string, boolean>;
  syncing: boolean;
  lastSynced: number | null;
  error: string | null;
  init: () => Promise<void>;
  signUp: (email: string, password: string) => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  deleteAccount: (password: string) => Promise<void>;
  setConsent: (kind: string, granted: boolean) => Promise<void>;
  refreshPlan: () => Promise<void>;
  syncNow: () => Promise<void>;
}

let inFlight: Promise<void> | null = null;

export const useAccount = create<AccountState>((set, get) => {
  const adopt = async (r: { token: string; user: { id: string; email: string }; plan: Plan }) => {
    await saveToken(r.token);
    usePlanStore.getState().setPlan(r.plan);
    set({ token: r.token, email: r.user.email, userId: r.user.id, error: null });
  };
  const clear = async () => {
    await saveToken(null);
    usePlanStore.getState().setPlan('free');
    set({ token: null, email: null, userId: null, consents: {}, lastSynced: null, error: null });
  };

  return {
    ready: false,
    token: null,
    email: null,
    userId: null,
    consents: {},
    syncing: false,
    lastSynced: null,
    error: null,

    async init() {
      const token = await loadToken();
      if (token) {
        try {
          const me = await accountApi.me(token);
          usePlanStore.getState().setPlan(me.plan);
          set({ token, email: me.user.email, userId: me.user.id, consents: me.consents });
        } catch (e) {
          if (e instanceof ApiError && e.status === 401) await saveToken(null); // expired or signed out elsewhere
          else set({ token, error: 'Offline. Your data is safe on this device.' }); // keep the sign-in; try again later
        }
      }
      set({ ready: true });
    },

    async signUp(email, password) {
      await adopt(await accountApi.register(email, password));
      await get().syncNow();
    },
    async signIn(email, password) {
      await adopt(await accountApi.login(email, password));
      await get().syncNow();
    },
    async signOut() {
      const t = get().token;
      if (t) await accountApi.logout(t).catch(() => undefined);
      await clear();
    },
    async deleteAccount(password) {
      const { token, userId } = get();
      if (!token) return;
      await accountApi.remove(token, password);
      if (userId) await AsyncStorage.removeItem(BASE_KEY(userId));
      await clear();
    },
    async setConsent(kind, granted) {
      const t = get().token;
      if (!t) return;
      const r = await accountApi.setConsent(t, kind, granted);
      set({ consents: r.consents });
    },
    async refreshPlan() {
      const t = get().token;
      if (!t) return;
      try {
        const me = await accountApi.me(t);
        usePlanStore.getState().setPlan(me.plan);
        set({ consents: me.consents });
      } catch { /* keep what we had */ }
    },

    async syncNow() {
      if (inFlight) return inFlight;
      const { token, userId } = get();
      if (!token || !userId) return;
      set({ syncing: true, error: null });
      inFlight = (async () => {
        try {
          await syncOnce({
            api: { get: () => accountApi.getSync(token), put: (v, d) => accountApi.putSync(token, v, d) },
            getLocal: () => pickSyncData(useStore.getState()),
            applyLocal: (d) => useStore.setState(d),
            loadBase: async () => {
              const raw = await AsyncStorage.getItem(BASE_KEY(userId));
              return raw ? (JSON.parse(raw) as BaseRecord) : null;
            },
            saveBase: (b) => AsyncStorage.setItem(BASE_KEY(userId), JSON.stringify(b)),
          });
          set({ lastSynced: Date.now() });
        } catch (e) {
          if (e instanceof ApiError && e.status === 401) await clear();
          else set({ error: e instanceof Error ? e.message : 'Sync failed.' });
        } finally {
          set({ syncing: false });
          inFlight = null;
        }
      })();
      return inFlight;
    },
  };
});

/** Syncs a few seconds after any change to your data. Returns a stop function. */
export function startAutoSync(delayMs = 3000): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const unsub = useStore.subscribe((s, prev) => {
    const a = pickSyncData(s);
    const b = pickSyncData(prev);
    if ((Object.keys(a) as (keyof SyncData)[]).every((k) => a[k] === b[k])) return;
    if (!useAccount.getState().token) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void useAccount.getState().syncNow(), delayMs);
  });
  return () => {
    unsub();
    if (timer) clearTimeout(timer);
  };
}
