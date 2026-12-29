import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { create } from 'zustand';
import { forgetBases } from '../sync/session';
import { BACKUP_KEY, safeStorage, SET_ASIDE_PREFIX } from './safeStorage';
import { createAppStore, DATA_KEY, DATA_VERSION } from './store';

/** Why the saved data could not be opened, or null when all is well. */
export const useStorageProblem = create<{ problem: string | null }>(() => ({ problem: null }));

const storage = safeStorage(AsyncStorage, DATA_VERSION);
export const useStore = createAppStore(storage, Date.now, (error) => {
  // Also covers data that could be read but not converted.
  if (error) storage.block();
  useStorageProblem.setState({ problem: error ? (error instanceof Error ? error.message : 'The saved data could not be read.') : null });
});

/** True once persisted data has been read from device storage. */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    (onChange) => useStore.persist.onFinishHydration(onChange),
    () => useStore.persist.hasHydrated(),
    () => false,
  );
}

export const retryOpen = async () => { await useStore.persist.rehydrate(); };

/** The unreadable data as text, so the person can keep it or send it for repair. */
export const readRaw = async () => (await AsyncStorage.getItem(DATA_KEY)) ?? '';

/** Moves the unreadable data aside, without deleting it, and starts with an empty log. */
export async function startFresh(): Promise<void> {
  const raw = await AsyncStorage.getItem(DATA_KEY);
  if (raw !== null) await AsyncStorage.setItem(`${SET_ASIDE_PREFIX}${Date.now()}`, raw);
  // Without this, the next sync would take the empty log for a deletion and empty the account too.
  await forgetBases();
  await AsyncStorage.removeItem(DATA_KEY);
  storage.release();
  await useStore.persist.rehydrate();
}

/** Older copies of the data, which must go too when a person clears the device. */
export async function forgetCopies(): Promise<void> {
  const keys = await AsyncStorage.getAllKeys();
  for (const k of keys) if (k === BACKUP_KEY || k.startsWith(SET_ASIDE_PREFIX)) await AsyncStorage.removeItem(k);
}
