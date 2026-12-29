import { create } from 'zustand';
import type { Plan } from '../core/plans';
import { deepEqual, EMPTY_SYNC, type SyncData } from '../core/sync';
import { accountApi, ApiError } from '../lib/accountApi';
import { usePlanStore } from '../lib/plan';
import { dismissUndo } from '../lib/undo';
import { loadToken, saveToken } from '../lib/tokenStore';
import { forgetCopies, useStore } from '../store';
import { syncOnce, wipeRemote } from './engine';
import { forgetBases, loadBase, loadOwner, loadUser, saveBase, saveOwner, saveUser, type SessionUser } from './session';

export function pickSyncData(s: ReturnType<typeof useStore.getState>): SyncData {
  return { foods: s.foods, foodSnapshots: s.foodSnapshots, entries: s.entries, meals: s.meals, favorites: s.favorites, targets: s.targets, profile: s.profile, priorityNutrients: s.priorityNutrients, workouts: s.workouts, trainingPlan: s.trainingPlan, races: s.races, checkIns: s.checkIns };
}

/** True when there is something on this device that would be mixed into an account. */
function hasLocalData(): boolean {
  const s = useStore.getState();
  return s.groceryItems.length > 0 || !deepEqual(pickSyncData(s), EMPTY_SYNC);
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
  /** The data on this device was made with a different account. Nothing syncs until the person says what to do with it. */
  otherOwner: boolean;
  /** Goes up each time this device's data is cleared, so open forms can start over. */
  clears: number;
  init: () => Promise<void>;
  signUp: (email: string, password: string) => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  deleteAccount: (password: string) => Promise<void>;
  setConsent: (kind: string, granted: boolean) => Promise<void>;
  refreshPlan: () => Promise<void>;
  syncNow: () => Promise<void>;
  /** Answers `otherOwner`: start clean with the account's own data, or add this device's data to it. */
  resolveOwner: (choice: 'clear' | 'merge') => Promise<void>;
  /** Empties this device and signs out. The account's copy is not touched. */
  clearDevice: () => Promise<void>;
  /** Deletes the log everywhere: the account's copy, this device, and other devices when they next sync. Keeps the account. */
  deleteEverywhere: () => Promise<void>;
}

let inFlight: Promise<void> | null = null;
/** Goes up whenever the session or the data changes hands. A sync that started before then must not touch anything afterwards. */
let era = 0;

export const useAccount = create<AccountState>((set, get) => {
  /** Records who is signed in, and holds syncing if the data here belongs to someone else. */
  const identify = async (user: SessionUser) => {
    await saveUser(user);
    const owner = await loadOwner(user.id);
    const otherOwner = owner !== null && owner !== user.id && hasLocalData();
    if (!otherOwner) await saveOwner(user.id);
    set({ email: user.email, userId: user.id, otherOwner });
  };
  const adopt = async (r: { token: string; user: SessionUser; plan: Plan }) => {
    era++;
    inFlight = null;
    await saveToken(r.token);
    usePlanStore.getState().setPlan(r.plan);
    // The owner is settled before the token is set, so an automatic sync cannot slip in between.
    await identify(r.user);
    set({ token: r.token, error: null });
  };
  const clear = async () => {
    era++;
    inFlight = null;
    usePlanStore.getState().setPlan('free');
    set({ token: null, email: null, userId: null, consents: {}, syncing: false, lastSynced: null, error: null, otherOwner: false });
    await saveToken(null);
    await saveUser(null);
  };
  const emptyDevice = async () => {
    // An undo offered before must not bring anything back.
    dismissUndo();
    useStore.getState().resetAll();
    await forgetCopies();
    set({ clears: get().clears + 1 });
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
    otherOwner: false,
    clears: 0,

    async init() {
      const token = await loadToken();
      if (token) {
        try {
          const me = await accountApi.me(token);
          usePlanStore.getState().setPlan(me.plan);
          await identify(me.user);
          set({ token, consents: me.consents });
        } catch (e) {
          if (e instanceof ApiError && e.status === 401) await clear(); // expired or signed out elsewhere
          else {
            const user = await loadUser();
            if (user) await identify(user);
            set({ token, error: 'Offline. Your data is safe on this device.' }); // keep the sign-in; try again later
          }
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
      await forgetBases();
    },
    async deleteAccount(password) {
      const { token } = get();
      if (!token) return;
      await accountApi.remove(token, password);
      await clear();
      await forgetBases();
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
        if (get().token !== t) return;
        usePlanStore.getState().setPlan(me.plan);
        if (!get().userId) await identify(me.user);
        set({ consents: me.consents });
      } catch { /* keep what we had */ }
    },

    async syncNow() {
      if (inFlight) return inFlight;
      // An offline start may not know the account yet.
      if (get().token && !get().userId) await get().refreshPlan();
      if (inFlight) return inFlight;
      const { token, userId, otherOwner } = get();
      if (token && !userId) set({ error: 'Offline. Your data is safe on this device.' });
      if (!token || !userId || otherOwner) return;
      const mine = era;
      const current = <T,>(value: T): T => {
        if (era !== mine) throw new Error('This sync was replaced.');
        return value;
      };
      set({ syncing: true, error: null });
      const run = (async () => {
        try {
          await syncOnce({
            api: { get: () => accountApi.getSync(token), put: (v, d) => accountApi.putSync(token, v, d) },
            getLocal: () => current(pickSyncData(useStore.getState())),
            applyLocal: (d) => useStore.setState(current(d)),
            loadBase: async () => current(await loadBase(userId)),
            saveBase: async (b) => saveBase(userId, current(b)),
          });
          if (era === mine) set({ lastSynced: Date.now() });
        } catch (e) {
          if (era !== mine) return;
          if (e instanceof ApiError && e.status === 401) await clear();
          else set({ error: e instanceof Error ? e.message : 'Sync failed.' });
        } finally {
          if (era === mine) {
            set({ syncing: false });
            inFlight = null;
          }
        }
      })();
      inFlight = run;
      return run;
    },

    async resolveOwner(choice) {
      const { userId, otherOwner } = get();
      if (!userId || !otherOwner) return;
      await forgetBases();
      if (choice === 'clear') await emptyDevice();
      await saveOwner(userId);
      set({ otherOwner: false });
      await get().syncNow();
    },

    async clearDevice() {
      const t = get().token;
      // Sign out first: once there is no session, emptying the store cannot be synced as a deletion.
      await clear();
      if (t) void accountApi.logout(t).catch(() => undefined);
      await forgetBases();
      await saveOwner(null);
      await emptyDevice();
    },

    async deleteEverywhere() {
      const { token, userId } = get();
      if (!token || !userId) throw new Error("Can't reach your account. Check your connection and try again.");
      era++;
      inFlight = null;
      set({ syncing: false });
      const base = await wipeRemote({ get: () => accountApi.getSync(token), put: (v, d) => accountApi.putSync(token, v, d) });
      await saveBase(userId, base);
      await saveOwner(userId);
      await emptyDevice();
      set({ otherOwner: false, lastSynced: Date.now(), error: null });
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
