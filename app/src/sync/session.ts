import AsyncStorage from '@react-native-async-storage/async-storage';
import type { BaseRecord } from './engine';

/** Who is signed in, whose data is on this device, and what was last synced. The sign-in token itself is in lib/tokenStore. */
export interface SessionUser {
  id: string;
  email: string;
}

const USER_KEY = 'fuel-session-user-v1';
const OWNER_KEY = 'fuel-data-owner-v1';
const BASE_PREFIX = 'fuel-sync-base-v1:';

/** Kept so an offline start still knows which account it belongs to. */
export async function loadUser(): Promise<SessionUser | null> {
  try {
    const u = JSON.parse((await AsyncStorage.getItem(USER_KEY)) ?? 'null') as Partial<SessionUser> | null;
    return u && typeof u.id === 'string' && typeof u.email === 'string' ? { id: u.id, email: u.email } : null;
  } catch {
    return null;
  }
}
export async function saveUser(u: SessionUser | null): Promise<void> {
  if (u) await AsyncStorage.setItem(USER_KEY, JSON.stringify(u));
  else await AsyncStorage.removeItem(USER_KEY);
}

const baseKeys = async () => (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(BASE_PREFIX));

/** The account whose data is on this device, or null when it was made before any sign-in. */
export async function loadOwner(userId: string): Promise<string | null> {
  const saved = await AsyncStorage.getItem(OWNER_KEY);
  if (saved) return saved;
  // Installs from before owners were recorded: the sync record says which account was used here.
  const ids = (await baseKeys()).map((k) => k.slice(BASE_PREFIX.length));
  return ids.includes(userId) ? userId : (ids[0] ?? null);
}
export async function saveOwner(id: string | null): Promise<void> {
  if (id) await AsyncStorage.setItem(OWNER_KEY, id);
  else await AsyncStorage.removeItem(OWNER_KEY);
}

export async function loadBase(userId: string): Promise<BaseRecord | null> {
  const raw = await AsyncStorage.getItem(BASE_PREFIX + userId);
  return raw ? (JSON.parse(raw) as BaseRecord) : null;
}
export const saveBase = (userId: string, b: BaseRecord) => AsyncStorage.setItem(BASE_PREFIX + userId, JSON.stringify(b));

/**
 * Forgets what was last synced. The next sync then only adds the two sides together. Without this, a device that
 * was emptied would look like a person who deleted everything, and the account's copy would be deleted to match.
 */
export async function forgetBases(): Promise<void> {
  for (const k of await baseKeys()) await AsyncStorage.removeItem(k);
}
