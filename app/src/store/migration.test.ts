import { beforeEach, describe, expect, it, vi } from 'vitest';
import { dayTotals, resolveEntries } from '../core/calc';
import type { Food, LogEntry } from '../core/types';
import { BACKUP_KEY, SET_ASIDE_PREFIX } from './safeStorage';
import { DATA_KEY, DATA_VERSION } from './store';

const h = vi.hoisted(() => ({ disk: new Map<string, string>(), full: { value: false } }));
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => h.disk.get(k) ?? null,
    setItem: async (k: string, v: string) => {
      if (h.full.value && h.disk.has(BACKUP_KEY)) throw new Error('disk full');
      h.disk.set(k, v);
    },
    removeItem: async (k: string) => void h.disk.delete(k),
    getAllKeys: async () => [...h.disk.keys()],
  },
}));

async function boot() {
  vi.resetModules();
  const m = await import('./index');
  await vi.waitFor(() => expect(m.useStore.persist.hasHydrated() || m.useStorageProblem.getState().problem !== null).toBe(true));
  return m;
}

const food = (id: string, calories: number, extra: Partial<Food> = {}): Food => ({ id, source: 'usda', name: id, servings: [{ label: '100 g', grams: 100 }], per100g: { calories, protein: 7.3, iron: 1.1 }, ...extra });
const entry = (id: string, foodId: string, grams: number): LogEntry => ({ id, date: '2026-12-01', slot: 'lunch', foodId, grams, loggedAt: 1 });
const foods = { a: food('a', 379), b: food('b', 61, { brand: 'Brand' }) };
const entries = [entry('1', 'a', 53), entry('2', 'a', 118), entry('3', 'b', 244), entry('4', 'gone', 100)];
const v1 = JSON.stringify({ state: { foods, entries, favorites: ['a'], groceryItems: [] }, version: 1 });

beforeEach(() => { h.disk.clear(); h.full.value = false; });

describe('opening data from version 1', () => {
  it('gives the same totals, keeps a copy of the original, and saves the new form', async () => {
    h.disk.set(DATA_KEY, v1);
    const s = (await boot()).useStore.getState();
    expect(dayTotals(resolveEntries(s.entries, s.foods, s.foodSnapshots))).toEqual(dayTotals(resolveEntries(entries, foods)));
    expect(s.entries.map((e) => e.id)).toEqual(['1', '2', '3', '4']);
    expect(s.favorites).toEqual(['a']);
    expect(Object.keys(s.foodSnapshots)).toHaveLength(2);
    expect(h.disk.get(BACKUP_KEY)).toBe(v1);
    expect(JSON.parse(h.disk.get(DATA_KEY)!).version).toBe(DATA_VERSION);
  });
  it('does not touch the copy on later starts', async () => {
    h.disk.set(DATA_KEY, v1);
    (await boot()).useStore.getState().toggleFavorite('b');
    const s = (await boot()).useStore.getState();
    expect(s.favorites).toEqual(['a', 'b']);
    expect(h.disk.get(BACKUP_KEY)).toBe(v1);
  });
  it('gives up the old copy, not the log, when the device is full', async () => {
    h.disk.set(DATA_KEY, v1);
    const m = await boot();
    h.full.value = true;
    m.useStore.getState().toggleFavorite('b');
    await vi.waitFor(() => expect(JSON.parse(h.disk.get(DATA_KEY)!).state.favorites).toEqual(['a', 'b']));
    expect(h.disk.has(BACKUP_KEY)).toBe(false);
  });
});

describe('data that cannot be opened', () => {
  const broken = {
    'cut off': v1.slice(0, 200),
    'from a newer app': JSON.stringify({ state: { foods, entries }, version: DATA_VERSION + 1 }),
    'with a damaged log': JSON.stringify({ state: { foods, entries: 'oops' }, version: 1 }),
    'that fails to convert': JSON.stringify({ state: { foods, entries: [null] }, version: 1 }),
  };
  it.each(Object.entries(broken))('%s: reports it and never writes over it', async (_name, raw) => {
    h.disk.set(DATA_KEY, raw);
    const m = await boot();
    expect(m.useStore.persist.hasHydrated()).toBe(false);
    expect(m.useStorageProblem.getState().problem).toBeTruthy();
    m.useStore.getState().toggleFavorite('x');
    await new Promise((r) => setTimeout(r, 5));
    expect(h.disk.get(DATA_KEY)).toBe(raw);
    expect(await m.readRaw()).toBe(raw);
  });
  it('opens on a second try once the data is readable', async () => {
    h.disk.set(DATA_KEY, 'nonsense');
    const m = await boot();
    h.disk.set(DATA_KEY, v1);
    await m.retryOpen();
    expect(m.useStorageProblem.getState().problem).toBeNull();
    expect(m.useStore.getState().entries).toHaveLength(4);
  });
  it('sets the data aside on a fresh start, and drops the sync record so the account is not emptied', async () => {
    h.disk.set(DATA_KEY, 'nonsense');
    h.disk.set('fuel-sync-base-v1:u', '{}');
    const m = await boot();
    await m.startFresh();
    expect(m.useStore.persist.hasHydrated()).toBe(true);
    expect(m.useStorageProblem.getState().problem).toBeNull();
    expect([...h.disk].filter(([k]) => k.startsWith(SET_ASIDE_PREFIX)).map(([, v]) => v)).toEqual(['nonsense']);
    expect(h.disk.has('fuel-sync-base-v1:u')).toBe(false);
    m.useStore.getState().toggleFavorite('a');
    await vi.waitFor(() => expect(JSON.parse(h.disk.get(DATA_KEY)!).state.favorites).toEqual(['a']));
    await m.forgetCopies();
    expect([...h.disk.keys()]).toEqual([DATA_KEY]);
  });
});
