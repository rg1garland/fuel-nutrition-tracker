import { describe, expect, it } from 'vitest';
import type { StateStorage } from 'zustand/middleware';
import { resolveEntries } from '../core/calc';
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
  it('keeps past days as they were when a food changes, until the person asks for the new numbers', () => {
    const s = createAppStore(memory(), () => T);
    const kcal = () => resolveEntries(s.getState().entries, s.getState().foods, s.getState().foodSnapshots).map((r) => r.nutrients.calories);
    s.getState().upsertFood(food('a'));
    const e = s.getState().logFood({ foodId: 'a', grams: 100, slot: 'lunch' })!;
    s.getState().upsertFood({ ...food('a'), per100g: { calories: 250 } });
    s.getState().logFood({ foodId: 'a', grams: 100, slot: 'lunch' });
    expect(kcal()).toEqual([100, 250]);
    s.getState().updateEntry(e.id, { grams: 200 });
    expect(kcal()).toEqual([200, 250]);
    s.getState().refreshEntry(e.id);
    expect(kcal()).toEqual([500, 250]);
  });
  it('remembers the size that was picked, and forgets it when a weight is typed', () => {
    const s = createAppStore(memory(), () => T);
    s.getState().upsertFood(food('a'));
    const serving = { label: '1 large (50 g)', grams: 50, count: 2 };
    const e = s.getState().logFood({ foodId: 'a', grams: 100, slot: 'lunch', serving })!;
    s.getState().updateEntry(e.id, { slot: 'dinner' });
    expect(s.getState().entries[0].serving).toEqual(serving);
    s.getState().updateEntry(e.id, { grams: 90 });
    expect(s.getState().entries[0].serving).toBeUndefined();
  });
  it('hides a removed food from favorites and can bring it back', () => {
    const s = createAppStore(memory(), () => T);
    s.getState().upsertFood(food('a'));
    s.getState().toggleFavorite('a');
    s.getState().setArchived('a', true);
    expect(s.getState()).toMatchObject({ favorites: [], foods: { a: { archived: true } } });
    s.getState().setArchived('a', false);
    expect(s.getState().foods.a).toEqual(food('a'));
  });
  it('puts a removed entry back in place with its old numbers, even after a sync dropped them', () => {
    const s = createAppStore(memory(), () => T);
    s.getState().upsertFood(food('a'));
    const [one, two] = [0, 1].map(() => s.getState().logFood({ foodId: 'a', grams: 100, slot: 'lunch' })!);
    const snapshot = s.getState().foodSnapshots[one.snapshotId!];
    s.getState().removeEntries([one.id]);
    s.setState({ foodSnapshots: {} });
    s.getState().restoreEntry(one, 0, snapshot);
    s.getState().restoreEntry(one, 0, snapshot);
    expect(s.getState().entries).toEqual([one, two]);
    expect(s.getState().foodSnapshots[one.snapshotId!]).toEqual(snapshot);
  });
  it('copies one meal to another day with current numbers, and foods that are gone with their old ones', () => {
    const s = createAppStore(memory(), () => T);
    for (const id of ['a', 'b']) s.getState().upsertFood(food(id));
    const serving = { label: '1 large (50 g)', grams: 50, count: 2 };
    s.getState().logFood({ foodId: 'a', grams: 100, slot: 'lunch', date: '2026-11-05', serving });
    s.getState().logFood({ foodId: 'b', grams: 100, slot: 'lunch', date: '2026-11-05' });
    s.getState().logFood({ foodId: 'b', grams: 100, slot: 'dinner', date: '2026-11-05' });
    s.setState({ foods: { a: { ...food('a'), per100g: { calories: 250 } } } });
    const copies = s.getState().copyMeal('2026-11-05', '2026-11-06', 'lunch');
    expect(copies).toHaveLength(2);
    expect(copies[0]).toMatchObject({ date: '2026-11-06', slot: 'lunch', serving });
    expect(resolveEntries(copies, s.getState().foods, s.getState().foodSnapshots).map((r) => r.nutrients.calories)).toEqual([250, 100]);
    expect(s.getState().entries).toHaveLength(5);
    expect(s.getState().copyMeal('2026-11-01', '2026-11-06', 'lunch')).toEqual([]);
  });
  it('changes a saved meal, and puts a deleted one back in place', () => {
    const s = createAppStore(memory(), () => T);
    s.getState().upsertFood(food('a'));
    const m = s.getState().saveMeal('One', [{ foodId: 'a', grams: 100 }])!;
    s.getState().saveMeal('Two', [{ foodId: 'a', grams: 100 }]);
    expect(s.getState().updateMeal(m.id, ' First ', [{ foodId: 'a', grams: 50 }])).toBe(true);
    expect(s.getState().updateMeal(m.id, '', [])).toBe(false);
    const changed = s.getState().meals[0];
    s.getState().deleteMeal(m.id);
    s.getState().restoreMeal(changed, 0);
    expect(s.getState().meals.map((x) => [x.name, x.items[0].grams])).toEqual([['First', 50], ['Two', 100]]);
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
  it('builds a local grocery list from hand entries and saved meals', () => {
    const s = createAppStore(memory(), () => T);
    s.getState().upsertFood(food('oats'));
    s.getState().upsertFood(food('milk'));
    s.getState().addGroceryItem('Oats', 100, 'g');
    const meal = s.getState().saveMeal('Breakfast', [{ foodId: 'oats', grams: 80 }, { foodId: 'milk', grams: 200 }])!;
    expect(s.getState().addMealToGrocery(meal.id)).toBe(2);
    expect(s.getState().groceryItems.map((item) => [item.name, item.quantity])).toEqual([
      ['Oats', { amount: 180, unit: 'g' }],
      ['milk', { amount: 200, unit: 'g' }],
    ]);
    expect(s.getState().addMealToGrocery('missing')).toBe(0);
  });
  it('stores selected product sizes and removes checked grocery items', () => {
    const s = createAppStore(memory(), () => T);
    s.getState().addGroceryItem('Milk', 2, 'l');
    const item = s.getState().groceryItems[0];
    s.getState().setGroceryProduct(item.id, { ...food('product'), packageSize: { amount: 1, unit: 'l' } });
    expect(s.getState().foods.product).toBeUndefined();
    expect(s.getState().groceryItems[0]).toMatchObject({
      product: { id: 'product', name: 'product', packageSize: { amount: 1, unit: 'l' }, per100g: { calories: 100, protein: 10 } },
    });
    s.getState().toggleGroceryItem(item.id);
    s.getState().clearCheckedGroceryItems();
    expect(s.getState().groceryItems).toEqual([]);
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
  it('persists grocery items on the device', async () => {
    const storage = memory();
    const a = createAppStore(storage, () => T);
    a.getState().addGroceryItem('Oats', 250, 'g');
    const b = createAppStore(storage, () => T);
    await b.persist.rehydrate();
    expect(b.getState().groceryItems).toHaveLength(1);
    expect(b.getState().groceryItems[0]).toMatchObject({ name: 'Oats', quantity: { amount: 250, unit: 'g' } });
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
