import { describe, expect, it } from 'vitest';
import type { StateStorage } from 'zustand/middleware';
import type { Food } from '../core/types';
import { createAppStore } from './store';

function memory(): StateStorage {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
}
const food = (id: string): Food => ({ id, source: 'custom', name: id, servings: [{ label: '100 g', grams: 100 }], per100g: { calories: 100, protein: 10 } });
const T = new Date(2026, 10, 6, 12).getTime();

describe('app store', () => {
  it('logs food on the current local day and refuses unknown foods or zero grams', () => {
    const s = createAppStore(memory(), () => T);
    s.getState().upsertFood(food('a'));
    expect(s.getState().logFood({ foodId: 'a', grams: 150, slot: 'lunch' })?.date).toBe('2026-11-06');
    expect(s.getState().logFood({ foodId: 'nope', grams: 100, slot: 'lunch' })).toBeNull();
    expect(s.getState().logFood({ foodId: 'a', grams: 0, slot: 'lunch' })).toBeNull();
    expect(s.getState().entries.length).toBe(1);
  });
  it('edits and removes entries', () => {
    const s = createAppStore(memory(), () => T);
    s.getState().upsertFood(food('a'));
    const e = s.getState().logFood({ foodId: 'a', grams: 100, slot: 'lunch' })!;
    s.getState().updateEntry(e.id, { grams: 200, slot: 'dinner' });
    expect(s.getState().entries[0]).toMatchObject({ grams: 200, slot: 'dinner' });
    s.getState().updateEntry(e.id, { grams: -5 });
    expect(s.getState().entries[0].grams).toBe(200);
    s.getState().removeEntry(e.id);
    expect(s.getState().entries).toEqual([]);
  });
  it('toggles favorites', () => {
    const s = createAppStore(memory(), () => T);
    s.getState().toggleFavorite('a');
    expect(s.getState().favorites).toEqual(['a']);
    s.getState().toggleFavorite('a');
    expect(s.getState().favorites).toEqual([]);
  });
  it('saves a meal and logs all of it', () => {
    const s = createAppStore(memory(), () => T);
    s.getState().upsertFood(food('a'));
    s.getState().upsertFood(food('b'));
    expect(s.getState().saveMeal('  ', [{ foodId: 'a', grams: 100 }])).toBeNull();
    expect(s.getState().saveMeal('Empty', [{ foodId: 'zzz', grams: 100 }])).toBeNull();
    const m = s.getState().saveMeal(' Lunch bowl ', [{ foodId: 'a', grams: 100 }, { foodId: 'b', grams: 50 }])!;
    expect(m.name).toBe('Lunch bowl');
    expect(s.getState().logMeal(m.id, 'lunch')).toBe(2);
    expect(s.getState().entries.every((e) => e.mealName === 'Lunch bowl')).toBe(true);
    expect(s.getState().logMeal('missing', 'lunch')).toBe(0);
  });
  it('keeps at most five priority nutrients, drops duplicates and macros, and survives a reload', async () => {
    const storage = memory();
    const a = createAppStore(storage, () => T);
    a.getState().setPriorityNutrients(['iron', 'iron', 'zinc', 'calories', 'vitaminD', 'folate', 'magnesium', 'potassium']);
    expect(a.getState().priorityNutrients).toEqual(['iron', 'zinc', 'vitaminD', 'folate', 'magnesium']);
    const b = createAppStore(storage, () => T);
    await b.persist.rehydrate();
    expect(b.getState().priorityNutrients).toEqual(['iron', 'zinc', 'vitaminD', 'folate', 'magnesium']);
  });
  it('turns a profile into targets only when the profile is valid', () => {
    const s = createAppStore(memory(), () => T);
    expect(s.getState().applyProfileTargets()).toBe(false);
    s.getState().setProfile({ sex: 'male', age: 40, weightKg: 85, heightCm: 180, activity: 'light', goal: 'maintain' });
    expect(s.getState().applyProfileTargets()).toBe(true);
    expect(s.getState().targets.calories).toBeGreaterThan(2000);
    s.getState().setProfile({ sex: 'male', age: 3 } as never);
    expect(s.getState().profile).toBeNull();
  });
  it('resetAll clears everything', () => {
    const s = createAppStore(memory(), () => T);
    s.getState().upsertFood(food('a'));
    s.getState().setPriorityNutrients(['iron']);
    s.getState().resetAll();
    expect(s.getState()).toMatchObject({ foods: {}, entries: [], priorityNutrients: [], profile: null });
  });
});
