import { describe, expect, it, vi } from 'vitest';
import { mergeDuplicates } from './dedupe.js';
import { createFoodService } from './foods.js';
import { parseOffProduct } from './off.js';
import type { Food } from './types.js';
import { parseUsdaFood } from './usda.js';

const nutriments = { 'energy-kcal_100g': 61, proteins_100g: 3.2, carbohydrates_100g: 4.8, fat_100g: 3.3 };
const off = (extra: object) => parseOffProduct({ code: '1', product_name: 'Milk', nutriments, ...extra })!;

describe('foods measured by volume', () => {
  it('keeps a USDA branded serving in ml instead of dropping it', () => {
    const f = parseUsdaFood({ fdcId: 1, dataType: 'Branded', description: 'Whole milk', brandName: 'Dairy', servingSize: 240, servingSizeUnit: 'MLT', householdServingFullText: '1 cup', foodNutrients: [{ nutrientNumber: '208', value: 62 }] })!;
    expect(f).toMatchObject({ basis: 'ml', servings: [{ label: '100 ml', grams: 100 }, { label: '1 cup (240 ml)', grams: 240 }] });
  });
  it.each([
    [{ serving_size: '250 ml', serving_quantity: 250 }, 'ml'],
    [{ serving_size: '1 glass', serving_quantity: 200, serving_quantity_unit: 'ml' }, 'ml'],
    [{ serving_size: '12 fl oz (355 ml)', serving_quantity: 355 }, 'ml'],
    [{ quantity: '1 L' }, 'ml'],
    [{ serving_size: '30 g', serving_quantity: 30, quantity: '500 ml' }, undefined],
    [{ serving_size: '30 g with 125 ml milk', serving_quantity: 30 }, undefined],
    [{ quantity: '400 g' }, undefined],
    [{}, undefined],
  ])('reads %o from Open Food Facts as %s', (extra, basis) => expect(off(extra).basis).toBe(basis));
  it('does not mix numbers or sizes given by weight and by volume', () => {
    const a: Food = { ...off({ serving_size: '250 ml', serving_quantity: 250 }), per100g: { calories: 61, protein: 3.2, carbs: 4.8, fat: 3.3, calcium: 120 } };
    const b: Food = { id: 'usda:1', source: 'usda', quality: 'label', name: 'Milk', barcode: '1', servings: [{ label: '1 cup (244 g)', grams: 244 }], per100g: { calories: 60, iron: 1 } };
    const [m] = mergeDuplicates([a, b]);
    expect(m!.per100g.iron).toBeUndefined();
    expect(m!.servings.some((s) => s.grams === 244)).toBe(false);
  });
});

describe('merged records', () => {
  it('say which values came from the other kind of source', () => {
    const label: Food = { id: 'usda:1', source: 'usda', quality: 'label', name: 'Bar', barcode: '1', servings: [{ label: '100 g', grams: 100 }], per100g: { calories: 400, protein: 8, carbs: 60, fat: 14, sodium: 100 } };
    const community: Food = { ...label, id: 'off:1', source: 'off', quality: 'community', per100g: { calories: 405, protein: 8, fiber: 5, iron: 2 } };
    expect(mergeDuplicates([label, community])[0]!.filledFrom).toEqual([{ quality: 'community', nutrients: ['fiber', 'iron'] }]);
    expect(mergeDuplicates([label, { ...community, quality: 'label' }])[0]!.filledFrom).toBeUndefined();
  });
});

describe('suggestions while typing', () => {
  const egg: Food = { id: 'usda:1', source: 'usda', quality: 'verified', name: 'Egg, whole, raw', servings: [{ label: '100 g', grams: 100 }], per100g: { calories: 143, protein: 12.6, carbs: 0.7, fat: 9.5 } };
  it('use the local catalog and never call another service', () => {
    const fetch = vi.fn();
    expect(createFoodService({ fetch, usdaKey: 'k', nutrition: { search: () => [egg] } }).suggest('egg').map((f) => f.id)).toEqual(['usda:1']);
    expect(createFoodService({ fetch, usdaKey: 'k' }).suggest('egg')).toEqual([]);
    expect(createFoodService({ fetch, nutrition: { search: () => { throw new Error('locked'); } } }).suggest('egg')).toEqual([]);
    expect(fetch).not.toHaveBeenCalled();
  });
});
