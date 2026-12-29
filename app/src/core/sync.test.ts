import { describe, expect, it } from 'vitest';
import { EMPTY_SYNC, deepEqual, merge3, mergeSync, normalizeSync, type SyncData } from './sync';
import type { Food, LogEntry } from './types';

const food = (id: string): Food => ({ id, source: 'custom', name: id, servings: [{ label: '100 g', grams: 100 }], per100g: { calories: 100 } });
const entry = (id: string, grams = 100): LogEntry => ({ id, date: '2026-11-06', slot: 'lunch', foodId: 'f', grams, loggedAt: 1 });
const data = (o: Partial<SyncData> = {}): SyncData => ({ ...EMPTY_SYNC, ...o });

describe('merge3', () => {
  it('takes the side that changed', () => {
    expect(merge3(1, 1, 1)).toBe(1);
    expect(merge3(2, 1, 1)).toBe(2);
    expect(merge3(1, 3, 1)).toBe(3);
    expect(merge3(2, 2, 1)).toBe(2);
  });
  it('treats a deletion as a change, but keeps an edit over a deletion', () => {
    expect(merge3(undefined, 1, 1)).toBeUndefined();
    expect(merge3(1, undefined, 1)).toBeUndefined();
    expect(merge3(2, undefined, 1)).toBe(2);
    expect(merge3(undefined, 2, 1)).toBe(2);
  });
  it('lets this device win when both edited differently', () => {
    expect(merge3('mine', 'theirs', 'old')).toBe('mine');
  });
});

describe('mergeSync', () => {
  it('combines entries added on two devices', () => {
    const base = data({ entries: [entry('a')] });
    const phone = data({ entries: [entry('a'), entry('b')] });
    const web = data({ entries: [entry('a'), entry('c')] });
    expect(mergeSync(phone, web, base).entries.map((e) => e.id).sort()).toEqual(['a', 'b', 'c']);
  });
  it('carries a deletion made on the other device', () => {
    const base = data({ entries: [entry('a'), entry('b')] });
    const phone = data({ entries: [entry('a'), entry('b')] });
    const web = data({ entries: [entry('a')] });
    expect(mergeSync(phone, web, base).entries.map((e) => e.id)).toEqual(['a']);
  });
  it('does not bring back an entry this device deleted', () => {
    const base = data({ entries: [entry('a'), entry('b')] });
    const phone = data({ entries: [entry('a')] });
    const web = data({ entries: [entry('a'), entry('b')] });
    expect(mergeSync(phone, web, base).entries.map((e) => e.id)).toEqual(['a']);
  });
  it('keeps an edit over a deletion of the same entry', () => {
    const base = data({ entries: [entry('a', 100)] });
    const phone = data({ entries: [entry('a', 250)] });
    const web = data({ entries: [] });
    expect(mergeSync(phone, web, base).entries).toEqual([entry('a', 250)]);
  });
  it('merges foods, favorites and settings', () => {
    const base = data({ favorites: ['x'], priorityNutrients: ['iron'] });
    const phone = data({ foods: { p: food('p') }, favorites: ['x', 'y'], priorityNutrients: ['iron'] });
    const web = data({ foods: { w: food('w') }, favorites: [], priorityNutrients: ['zinc'], targets: { calories: 2200, protein: 100, carbs: 250, fat: 67 } });
    const m = mergeSync(phone, web, base);
    expect(Object.keys(m.foods).sort()).toEqual(['p', 'w']);
    expect(m.favorites).toEqual(['y']);
    expect(m.priorityNutrients).toEqual(['zinc']);
    expect(m.targets.calories).toBe(2200);
  });
  it('first sync with an empty base keeps everything from both sides', () => {
    const phone = data({ entries: [entry('a')] });
    const web = data({ entries: [entry('b')] });
    expect(mergeSync(phone, web, EMPTY_SYNC).entries.length).toBe(2);
  });
  it('is stable: merging twice gives the same result', () => {
    const base = data({ entries: [entry('a')] });
    const phone = data({ entries: [entry('a'), entry('b')] });
    const web = data({ entries: [entry('a'), entry('c')] });
    const once = mergeSync(phone, web, base);
    expect(deepEqual(mergeSync(once, web, base).entries.map((e) => e.id).sort(), once.entries.map((e) => e.id).sort())).toBe(true);
  });
});

describe('normalizeSync', () => {
  it('fills gaps and ignores junk', () => {
    expect(normalizeSync(null)).toEqual(EMPTY_SYNC);
    expect(normalizeSync({ entries: 'nope', foods: 3 })).toEqual(EMPTY_SYNC);
    expect(normalizeSync({ targets: { calories: 1800 } }).targets).toEqual({ calories: 1800, protein: 100, carbs: 250, fat: 67 });
  });
  it('ignores device-only grocery lists in account snapshots', () => {
    const snapshot = normalizeSync({ ...EMPTY_SYNC, groceryItems: [{ id: 'item', product: { id: 'food', name: 'Oats' } }] });
    expect(snapshot).not.toHaveProperty('groceryItems');
  });
});
