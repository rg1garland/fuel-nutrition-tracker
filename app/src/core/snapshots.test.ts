import { describe, expect, it } from 'vitest';
import { nutrientCoverage, resolveEntries } from './calc';
import { foodWarnings } from './foodCheck';
import { mergeFresh, originText, rankFoods, findByBarcode } from './foodList';
import { buildReport } from './report';
import { servingAmount, stepCount } from './servings';
import { freezeEntries, snapshotId, snapshotOf } from './snapshots';
import { EMPTY_SYNC, mergeSync, normalizeSync } from './sync';
import type { Food, LogEntry } from './types';

const food = (id: string, per100g: Food['per100g'], extra: Partial<Food> = {}): Food => ({ id, source: 'custom', name: id, servings: [{ label: '100 g', grams: 100 }], per100g, ...extra });
const entry = (id: string, foodId: string, grams = 100, extra: Partial<LogEntry> = {}): LogEntry => ({ id, date: '2026-12-01', slot: 'lunch', foodId, grams, loggedAt: 1, ...extra });

describe('snapshots', () => {
  it('have the same id on every device, whatever order the numbers were stored in', () => {
    const a = snapshotId({ name: 'Oats', per100g: { calories: 379, iron: 4 } });
    expect(snapshotId({ name: 'Oats', per100g: { iron: 4, calories: 379 } })).toBe(a);
    expect(snapshotId({ name: 'Oats', per100g: { calories: 380, iron: 4 } })).not.toBe(a);
    expect(snapshotId({ name: 'Oats', per100g: { calories: 379, iron: 4, zinc: 0 } })).not.toBe(a);
  });
  it('leave entries alone that already have one, even if it is missing', () => {
    const r = freezeEntries([entry('1', 'a', 100, { snapshotId: 'lost' })], { a: food('a', { calories: 100 }) });
    expect(r.entries[0].snapshotId).toBe('lost');
    expect(resolveEntries(r.entries, { a: food('a', { calories: 100 }) }, r.foodSnapshots)[0].nutrients.calories).toBe(100);
  });
  it('still count an entry whose food is gone', () => {
    const r = freezeEntries([entry('1', 'usda:9', 200)], { 'usda:9': food('usda:9', { calories: 50 }) });
    const [got] = resolveEntries(r.entries, {}, r.foodSnapshots);
    expect(got.nutrients.calories).toBe(100);
    expect(got.food).toMatchObject({ name: 'usda:9', source: 'usda' });
  });
});

describe('syncing snapshots', () => {
  const old = { ...EMPTY_SYNC, foods: { a: food('a', { calories: 400 }) }, entries: [entry('1', 'a')] };
  const v1 = () => { const copy: Partial<typeof old> = structuredClone(old); delete copy.foodSnapshots; return copy; };
  it('reads a copy from before snapshots as unchanged', () => {
    const local = normalizeSync(v1());
    expect(mergeSync(local, normalizeSync(v1()), normalizeSync(v1()))).toEqual(local);
  });
  it('keeps a past day when another device changes the food', () => {
    const base = normalizeSync(v1());
    const remote = { ...base, foods: { a: food('a', { calories: 250 }) } };
    const m = mergeSync(base, remote, base);
    expect(m.foods.a.per100g.calories).toBe(250);
    expect(resolveEntries(m.entries, m.foods, m.foodSnapshots)[0].nutrients.calories).toBe(400);
  });
  it('joins both sides and drops snapshots nothing uses', () => {
    const snap = snapshotOf(food('b', { calories: 9 }));
    const id = snapshotId(snap);
    const base = normalizeSync(v1());
    const remote = { ...base, entries: [entry('2', 'b', 100, { snapshotId: id })], foodSnapshots: { [id]: snap, unused: snap } };
    expect(Object.keys(mergeSync(base, remote, base).foodSnapshots)).toEqual([id]);
  });
});

describe('servings', () => {
  it.each([
    [{ label: '1 large (50 g)', grams: 50, count: 2 }, '2 large'],
    [{ label: '1 cup, sliced (150 g)', grams: 150, count: 1.5 }, '1.5 cups, sliced'],
    [{ label: '1 serving (400 g)', grams: 400, count: 1 }, '1 serving'],
    [{ label: '1 patty (85 g)', grams: 85, count: 2 }, '2 patties'],
    [{ label: '10 grapes (49 g)', grams: 49, count: 3 }, '3 × 10 grapes'],
    [{ label: '10 grapes (49 g)', grams: 49, count: 1 }, '10 grapes'],
  ])('%o reads "%s"', (s, text) => expect(servingAmount(s)).toBe(text));
  it('steps by one, with a half at the bottom', () => {
    expect([stepCount(1, 1), stepCount(2, -1), stepCount(1, -1), stepCount(0.5, -1), stepCount(0.5, 1), stepCount(1.5, -1)]).toEqual([2, 1, 0.5, 0.5, 1, 0.5]);
  });
});

describe('coverage', () => {
  const day = resolveEntries([entry('1', 'a'), entry('2', 'b', 300)], { a: food('a', { calories: 100, iron: 0 }), b: food('b', { calories: 100 }) });
  const report = (share: number, iron?: number) => buildReport({
    date: '2026-12-01', targets: { calories: 2000, protein: 100, carbs: 250, fat: 67 }, dailyValues: { iron: 18 }, nutrients: ['iron'], workouts: [], entryCount: 5,
    totals: { calories: 2000, protein: 100, ...(iron === undefined ? {} : { iron }) }, coverage: { iron: { listed: 3, total: 5, share } },
  }).lines.map((l) => l.text).join(' ');
  it('counts a listed zero as known and weighs foods by calories', () => {
    expect(nutrientCoverage(day, 'iron')).toEqual({ listed: 1, total: 2, share: 0.25 });
    expect(nutrientCoverage([], 'iron')).toEqual({ listed: 0, total: 0, share: 0 });
  });
  it('only calls a nutrient low when most of the food lists it', () => {
    expect(report(0.9, 2)).toMatch(/Below half.*Iron/);
    expect(report(0.5, 2)).not.toMatch(/Below half/);
    expect(report(0.5, 2)).toMatch(/Too few foods list these.*Iron \(3 of 5 foods\)/);
  });
});

describe('foods', () => {
  it('describe where their numbers come from without claiming a lab for all of them', () => {
    expect(originText({ dataset: 'sr_legacy', release: '2018-04', measured: 17, estimated: 6, unstated: 7 })).toBe('USDA SR Legacy, April 2018. 17 of 30 values measured in a lab, 6 estimated, 7 with no method stated.');
    expect(originText({ dataset: 'survey', release: '2024-10-31', measured: 0, estimated: 0, unstated: 30 })).toBe('USDA survey foods (FNDDS), October 2024. How each value was obtained is not stated.');
    expect(originText({ dataset: 'branded' })).toBe('USDA Branded Foods.');
  });
  it('take new numbers but keep known sizes', () => {
    const saved = food('a', { calories: 1 }, { servings: [{ label: '1 cup', grams: 80 }], portionsChecked: true });
    expect(mergeFresh(saved, food('a', { calories: 2, sugar: 1 }))).toMatchObject({ per100g: { calories: 2, sugar: 1 }, portionsChecked: true, servings: [{ label: '1 cup' }, { label: '100 g' }] });
  });
  it('stay out of lists and barcode matches once removed', () => {
    const known = { a: food('a', { calories: 1 }, { archived: true, barcode: '12345678' }) };
    expect(rankFoods('a', known, [], [entry('1', 'a')], []).mine).toEqual([]);
    expect(findByBarcode(known, '12345678')).toBeUndefined();
  });
  it('warn about likely typing mistakes only', () => {
    expect(foodWarnings({ calories: 380, protein: 13, carbs: 67, fat: 7 })).toEqual([]);
    expect(foodWarnings({ calories: 150, protein: 11.3 })).toEqual([]);
    expect(foodWarnings({ calories: 38, protein: 13, carbs: 67, fat: 7 }, 50)[0]).toMatch(/about 192 kcal, but you entered 19\./);
    expect(foodWarnings({ carbs: 5, sugar: 9 })).toHaveLength(1);
  });
});
