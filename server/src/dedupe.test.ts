import { describe, expect, it } from 'vitest';
import type { Food, FoodQuality, Nutrients } from './types.js';
import { mergeDuplicates } from './dedupe.js';

const food = (id: string, name: string, quality: FoodQuality, per100g: Nutrients, extra: Partial<Food> = {}): Food => ({
  id, source: quality === 'community' ? 'off' : 'usda', quality, name, servings: [{ label: '100 g', grams: 100 }], per100g, ...extra,
});

describe('mergeDuplicates', () => {
  it('keeps the fuller record for one barcode and fills its gaps from the other', () => {
    const usda = food('usda:1', 'Granola bar', 'label', { calories: 400, protein: 8, carbs: 60, fat: 14 }, { brand: 'Acme', barcode: '0123456789012', servings: [{ label: '100 g', grams: 100 }, { label: '1 bar (40 g)', grams: 40 }] });
    const off = food('off:123456789012', 'Granola bar', 'community', { calories: 405, protein: 8, carbs: 61, fat: 14, fiber: 5, sodium: 120, iron: 2 }, { barcode: '123456789012', servings: [{ label: '100 g', grams: 100 }, { label: '1 serving (35 g)', grams: 35 }], packageSize: { amount: 240, unit: 'g' } });
    const out = mergeDuplicates([usda, off]);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ id: 'off:123456789012', quality: 'community' });
    expect(out[0]!.per100g).toMatchObject({ fiber: 5, iron: 2 });
    expect(out[0]!.brand).toBe('Acme');
    expect(out[0]!.packageSize).toEqual({ amount: 240, unit: 'g' });
    expect(out[0]!.servings.map((s) => s.label)).toEqual(['100 g', '1 serving (35 g)', '1 bar (40 g)']);
  });

  it('keeps how values were obtained when the live copy of the same food is the fuller one', () => {
    const local = food('usda:1', 'Egg', 'verified', { calories: 143 }, { origin: { dataset: 'sr_legacy', release: '2018-04', measured: 1, estimated: 0, unstated: 0 } });
    const live = food('usda:1', 'Egg', 'verified', { calories: 143, protein: 12 }, { origin: { dataset: 'sr_legacy' } });
    expect(mergeDuplicates([local, live])[0]!.origin?.measured).toBe(1);
  });

  it('on equal completeness prefers the more trusted record', () => {
    const a = food('off:1', 'Rice crackers', 'community', { calories: 380, protein: 7, carbs: 80, fat: 2 }, { barcode: '111' });
    const b = food('usda:1', 'Rice crackers', 'label', { calories: 381, protein: 7, carbs: 80, fat: 2 }, { barcode: '111' });
    expect(mergeDuplicates([a, b])[0]!.id).toBe('usda:1');
  });

  it('merges reference foods with the same name and matching energy', () => {
    const sr = food('usda:1', 'Bananas, raw', 'verified', { calories: 89, carbs: 22.8, protein: 1.09, fat: 0.33 });
    const foundation = food('usda:2', 'Bananas, raw', 'verified', { calories: 90, carbs: 22.8, protein: 1.1, fat: 0.3, potassium: 358, vitaminC: 8.7 });
    const out = mergeDuplicates([sr, foundation]);
    expect(out.map((f) => f.id)).toEqual(['usda:2']);
  });

  it('does not merge same-named foods whose energy disagrees, or that have different brands', () => {
    const raw = food('a', 'Chicken breast', 'verified', { calories: 120, protein: 22, carbs: 0, fat: 2.6 });
    const fried = food('b', 'Chicken breast', 'verified', { calories: 230, protein: 27, carbs: 8, fat: 10 });
    expect(mergeDuplicates([raw, fried])).toHaveLength(2);
    const x = food('c', 'Oat milk', 'label', { calories: 45, protein: 1, carbs: 7, fat: 1.5 }, { brand: 'Acme' });
    const y = food('d', 'Oat milk', 'label', { calories: 46, protein: 1, carbs: 7, fat: 1.5 }, { brand: 'Zed' });
    expect(mergeDuplicates([x, y])).toHaveLength(2);
  });

  it('keeps one record for a barcode but does not mix nutrients when the databases disagree on energy', () => {
    const a = food('usda:1', 'Spread', 'label', { calories: 539, protein: 6, carbs: 57, fat: 31, fiber: 2, iron: 3 }, { barcode: '5' });
    const b = food('off:5', 'Spread', 'community', { calories: 120, protein: 6, carbs: 57, fat: 31, vitaminC: 9 }, { barcode: '5' });
    const out = mergeDuplicates([a, b]);
    expect(out.map((f) => f.id)).toEqual(['usda:1']);
    expect(out[0]!.per100g.vitaminC).toBeUndefined();
  });

  it('keeps the order of first appearance and leaves a single food alone', () => {
    const a = food('1', 'Apple', 'verified', { calories: 52, carbs: 14 });
    const b = food('2', 'Pear', 'verified', { calories: 57, carbs: 15 });
    expect(mergeDuplicates([a, b])).toEqual([a, b]);
    expect(mergeDuplicates([])).toEqual([]);
  });
});
