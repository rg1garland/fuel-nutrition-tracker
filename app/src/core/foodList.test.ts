import { describe, expect, it } from 'vitest';
import { defaultServing, findByBarcode, rankFoods, servingKcal, servingText, trustOf } from './foodList';
import type { Food, LogEntry } from './types';

const food = (id: string, name: string, source: Food['source'] = 'usda', extra: Partial<Food> = {}): Food => ({
  id, source, name, servings: [{ label: '100 g', grams: 100 }], per100g: { calories: 200 }, ...extra,
});
const entry = (foodId: string, loggedAt: number): LogEntry => ({ id: `e${loggedAt}`, date: '2026-11-24', slot: 'lunch', foodId, grams: 100, loggedAt });

describe('serving text', () => {
  it('uses the first real serving and adds its weight when the name has none', () => {
    const f = food('a', 'Banana', 'usda', { servings: [{ label: '100 g', grams: 100 }, { label: '1 medium', grams: 118 }] });
    expect(defaultServing(f).label).toBe('1 medium');
    expect(servingText(f)).toBe('1 medium (118 g)');
    expect(servingKcal(f)).toBe(236);
  });
  it('keeps a label that already carries grams, and falls back to 100 g', () => {
    const f = food('a', 'Bar', 'off', { servings: [{ label: '100 g', grams: 100 }, { label: '1 serving (40 g)', grams: 40 }] });
    expect(servingText(f)).toBe('1 serving (40 g)');
    expect(servingText(food('b', 'Rice'))).toBe('100 g');
    expect(servingKcal(food('b', 'Rice'))).toBe(200);
  });
});

describe('usual serving', () => {
  const g100 = { label: '100 g', grams: 100 };
  const pick = (name: string, servings: Food['servings'], source: Food['source'] = 'usda') => defaultServing(food('x', name, source, { servings: [g100, ...servings] })).label;
  it('is a medium fruit, not a mashed cup', () => {
    expect(pick('Bananas, raw', [{ label: '1 cup, mashed (225 g)', grams: 225 }, { label: '1 small (101 g)', grams: 101 }, { label: '1 medium (118 g)', grams: 118 }, { label: '1 extra large (152 g)', grams: 152 }, { label: '1 NLEA serving (126 g)', grams: 126 }])).toBe('1 medium (118 g)');
  });
  it('is a large egg, whatever order the sizes come in', () => {
    expect(pick('Egg, whole, raw, fresh', [{ label: '1 extra large (56 g)', grams: 56 }, { label: '1 medium (44 g)', grams: 44 }, { label: '1 large (50 g)', grams: 50 }])).toBe('1 large (50 g)');
  });
  it('is a cup before an ounce or a single nut', () => {
    expect(pick('Almonds', [{ label: '1 nut (1 g)', grams: 1.2 }, { label: '1 oz (28 g)', grams: 28 }, { label: '1 cup (143 g)', grams: 143 }])).toBe('1 cup (143 g)');
  });
  it('keeps the package order for foods that are not reference data', () => {
    expect(pick('Bar', [{ label: '1 pack', grams: 60 }, { label: '1 medium bar', grams: 30 }], 'custom')).toBe('1 pack');
  });
  it('does not turn unknown calories into zero', () => {
    expect(servingKcal(food('x', 'Beans', 'usda', { per100g: { protein: 20 } }))).toBeUndefined();
  });
});

describe('findByBarcode', () => {
  const foods = { a: food('a', 'Bar', 'off', { barcode: '0012345678905' }), b: food('b', 'My bar', 'custom', { barcode: '12345678905' }), c: food('c', 'Rice') };
  it('ignores leading zeros and prefers the person\'s own food', () => {
    expect(findByBarcode(foods, '012345678905')?.id).toBe('b');
    expect(findByBarcode({ a: foods.a }, '12345678905')?.id).toBe('a');
    expect(findByBarcode(foods, '999')).toBeUndefined();
    expect(findByBarcode(foods, '000')).toBeUndefined();
  });
});

describe('rankFoods', () => {
  const known: Record<string, Food> = {
    fav: food('fav', 'Oat bran', 'usda'),
    rec1: food('rec1', 'Oats, rolled', 'usda'),
    rec2: food('rec2', 'Oat milk', 'off'),
    mine: food('mine', 'My oat cookies', 'custom'),
    other: food('other', 'Rice', 'usda'),
  };
  it('lists favorites, then recent by last use, then custom, then everything else', () => {
    const found = [food('db1', 'Oats, instant'), known.rec1, food('db2', 'Oatmeal')];
    const r = rankFoods('oat', known, ['fav'], [entry('rec2', 10), entry('rec1', 20)], found);
    expect(r.mine.map((f) => f.id)).toEqual(['fav', 'rec1', 'rec2', 'mine']);
    expect(r.other.map((f) => f.id)).toEqual(['db1', 'db2']);
  });
  it('only keeps local foods that match every word, and never lists one twice', () => {
    const r = rankFoods('oat cookies', known, ['fav', 'fav'], [entry('mine', 1), entry('mine', 2)], []);
    expect(r.mine.map((f) => f.id)).toEqual(['mine']);
  });
  it('still returns the person\'s own foods when the database found nothing', () => {
    expect(rankFoods('rice', known, [], [], []).mine).toEqual([]);
    expect(rankFoods('rice', known, [], [entry('other', 1)], []).mine.map((f) => f.id)).toEqual(['other']);
  });
});

describe('trustOf', () => {
  const base = { id: 'x', name: 'Oats', servings: [{ label: '100 g', grams: 100 }], per100g: { calories: 380 } };
  it('uses the quality the server set', () => {
    expect(trustOf({ ...base, source: 'usda', quality: 'verified' })).toBe('verified');
  });
  it('works it out for foods saved earlier', () => {
    expect(trustOf({ ...base, source: 'off' })).toBe('community');
    expect(trustOf({ ...base, source: 'usda', brand: 'Acme' })).toBe('label');
    expect(trustOf({ ...base, source: 'usda' })).toBe('verified');
    expect(trustOf({ ...base, source: 'custom' })).toBe('yours');
  });
});
