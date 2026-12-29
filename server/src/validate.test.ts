import { describe, expect, it } from 'vitest';
import { parseOffProduct } from './off.js';
import type { Food, FoodQuality, Nutrients } from './types.js';
import { checkFood, cleanServings, keepForBarcode, keepForSearch } from './validate.js';

const food = (per100g: Nutrients, quality: FoodQuality = 'label', extra: Partial<Food> = {}): Food => ({
  id: 'x', source: 'usda', quality, name: 'Thing', servings: [{ label: '100 g', grams: 100 }], per100g, ...extra,
});
const reasons = (f: Food) => checkFood(f).map((i) => i.reason);

describe('checkFood', () => {
  it('accepts a normal food', () => {
    expect(checkFood(food({ calories: 379, protein: 13.2, carbs: 67.7, fat: 6.5, sugar: 1, fiber: 10, saturatedFat: 1.2 }))).toEqual([]);
  });
  it('rejects impossible numbers', () => {
    expect(reasons(food({ calories: 300, protein: 50, carbs: 40, fat: 30 }))).toContain('protein, carbs and fat add up to more than 100 g');
    expect(reasons(food({ calories: 1200, fat: 90 }))).toContain('more calories than pure fat');
    expect(reasons(food({ calories: 100, carbs: 10, sugar: 20 }))).toContain('more sugar than carbs');
    expect(reasons(food({ calories: 100, carbs: 10, fiber: 20 }))).toContain('more fibre than carbs');
    const eu = { ...food({ calories: 200, protein: 15, carbs: 20, fat: 4, fiber: 40 }), source: 'off' as const, quality: 'community' as const };
    expect(keepForBarcode(eu)).not.toBeNull();
    expect(keepForSearch(eu)).toBeNull();
    const syrup = { ...food({ calories: 440, protein: 0, carbs: 110, fat: 0 }), basis: 'ml' as const };
    expect(checkFood(syrup)).toEqual([]);
    expect(reasons(food({ calories: 100, fat: 5, saturatedFat: 9 }))).toContain('more saturated fat than fat');
    expect(reasons(food({ calories: 100, sodium: 90_000 }))).toContain('more sodium than pure salt');
    expect(reasons(food({}))).toContain('no energy values');
  });
  it('keeps foods with no calories out of search, even reference data, but not out of a scan', () => {
    const beans = food({ protein: 24, carbs: 68, fat: 1.5 }, 'verified');
    expect(keepForSearch(beans)).toBeNull();
    expect(keepForBarcode(beans)).not.toBeNull();
  });
  it('flags calories that do not match the macros on label and community data only', () => {
    const odd = { calories: 50, protein: 20, carbs: 40, fat: 20 };
    expect(checkFood(food(odd, 'label')).map((i) => i.severity)).toEqual(['doubtful']);
    expect(checkFood(food(odd, 'community'))).toHaveLength(1);
    expect(checkFood(food(odd, 'verified'))).toEqual([]);
  });
  it('allows the small gaps fibre and alcohol cause', () => {
    expect(checkFood(food({ calories: 330, protein: 12, carbs: 68, fat: 2, fiber: 12 }))).toEqual([]);
  });
  it('is not fooled by foods with some macros missing', () => {
    expect(checkFood(food({ calories: 52, carbs: 14 }))).toEqual([]);
  });
});

describe('keeping foods', () => {
  const odd = food({ calories: 50, protein: 20, carbs: 40, fat: 20 });
  it('search drops doubtful and invalid foods; a scanned barcode only drops invalid ones', () => {
    expect(keepForSearch(odd)).toBeNull();
    expect(keepForBarcode(odd)).not.toBeNull();
    expect(keepForBarcode(food({ calories: 1200, fat: 90 }))).toBeNull();
  });
  it('removes servings with an impossible weight but keeps 100 g', () => {
    const f = food({ calories: 100, protein: 5, carbs: 10, fat: 2 }, 'label', { servings: [{ label: '100 g', grams: 100 }, { label: 'x', grams: 0 }, { label: 'y', grams: 9000 }, { label: '1 cup', grams: 240 }] });
    expect(cleanServings(f).servings.map((s) => s.label)).toEqual(['100 g', '1 cup']);
  });
});

describe('Open Food Facts energy repair', () => {
  const base = { code: '1', product_name: 'Bar', nutriments: { proteins_100g: 10, carbohydrates_100g: 60, fat_100g: 20 } };
  it('keeps the kcal figure when it matches the macros and kJ is wrong', () => {
    expect(parseOffProduct({ ...base, nutriments: { ...base.nutriments, 'energy-kcal_100g': 460, energy_100g: 3000 } })!.per100g.calories).toBe(460);
  });
  it('uses the kJ figure when the kcal field is the wrong one', () => {
    expect(parseOffProduct({ ...base, nutriments: { ...base.nutriments, 'energy-kcal_100g': 2000, energy_100g: 1925 } })!.per100g.calories).toBe(460.1);
  });
  it('leaves agreeing values alone', () => {
    expect(parseOffProduct({ ...base, nutriments: { ...base.nutriments, 'energy-kcal_100g': 460, energy_100g: 1925 } })!.per100g.calories).toBe(460);
  });
});
