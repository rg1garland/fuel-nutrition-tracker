import { describe, expect, it } from 'vitest';
import { addGroceryItem, addMealIngredients, convertQuantity, createGroceryItem, groceryCsv, groceryProductSource, groceryText, groupByAisle, packageCount, weeklyGroceryNutrition } from './grocery';
import type { Food } from './types';

const food = (id: string, name: string, extra: Partial<Food> = {}): Food => ({
  id,
  source: 'usda',
  name,
  servings: [{ label: '100 g', grams: 100 }],
  per100g: { calories: 100 },
  ...extra,
});

describe('grocery quantities', () => {
  it('converts only compatible units', () => {
    expect(convertQuantity(1, 'kg', 'g')).toBe(1000);
    expect(convertQuantity(1, 'l', 'ml')).toBe(1000);
    expect(convertQuantity(1, 'cup', 'ml')).toBeNull();
    expect(convertQuantity(1, 'g', 'ml')).toBeNull();
  });

  it('combines duplicate names in compatible units and unchecks newly needed items', () => {
    const oats = createGroceryItem(' Rolled Oats ', 100, 'g', 'a')!;
    const combined = addGroceryItem([{ ...oats, checked: true }], createGroceryItem('rolled oats', 0.25, 'kg', 'b')!);
    expect(combined).toHaveLength(1);
    expect(combined[0]).toMatchObject({ name: 'Rolled Oats', quantity: { amount: 350, unit: 'g' }, checked: false });
  });

  it('keeps duplicate names separate when their units cannot be converted', () => {
    const first = createGroceryItem('Tomatoes', 500, 'g', 'a')!;
    expect(addGroceryItem([first], createGroceryItem('tomatoes', 2, 'each', 'b')!)).toHaveLength(2);
  });

  it('creates saved-meal ingredients in grams and combines matching items', () => {
    const foods = { oat: food('oat', 'Oats'), milk: food('milk', 'Milk') };
    const first = createGroceryItem('Oats', 100, 'g', 'a')!;
    const items = addMealIngredients([first], [{ foodId: 'oat', grams: 80 }, { foodId: 'milk', grams: 200 }, { foodId: 'missing', grams: 50 }], foods, () => 'new');
    expect(items.map((item) => [item.name, item.quantity])).toEqual([
      ['Oats', { amount: 180, unit: 'g' }],
      ['Milk', { amount: 200, unit: 'g' }],
    ]);
    expect(items[0].nutritionPer100g).toEqual({ calories: 100 });
    expect(items[1].nutritionPer100g).toEqual({ calories: 100 });
  });

  it('estimates grocery-week totals and daily averages for matched weight amounts only', () => {
    const oats = { ...createGroceryItem('Oats', 200, 'g', 'oats')!, nutritionPer100g: { calories: 200, protein: 10, fiber: 5 } };
    const banana = {
      ...createGroceryItem('Bananas', 0.5, 'kg', 'bananas')!,
      product: { id: 'banana', name: 'Bananas', source: 'usda' as const, per100g: { calories: 100, carbs: 20 } },
    };
    const cupItem = { ...createGroceryItem('Milk', 2, 'cup', 'milk')!, nutritionPer100g: { calories: 50 } };
    const unlinked = createGroceryItem('Rice', 300, 'g', 'rice')!;
    const estimate = weeklyGroceryNutrition([oats, banana, cupItem, unlinked]);
    expect(estimate).toMatchObject({
      days: 7,
      totals: { calories: 900, protein: 20, carbs: 100, fiber: 10 },
      estimatedItems: 2,
      unestimatedItems: 2,
    });
    expect(estimate.dailyAverage.calories).toBeCloseTo(900 / 7);
  });
});

describe('grocery cart and exports', () => {
  it('groups grocery items by aisle and estimates only dimension-compatible package counts', () => {
    const oats = createGroceryItem('Oats', 850, 'g', 'oats')!;
    const milk = { ...createGroceryItem('Milk', 2, 'l', 'milk')!, packageSize: { amount: 1, unit: 'l' } };
    expect(groupByAisle([milk, oats]).map((group) => group.aisle)).toEqual(['Dairy & eggs', 'Pantry']);
    expect(packageCount(oats.quantity, { amount: 500, unit: 'g' })).toBe(2);
    expect(packageCount(oats.quantity, { amount: 1, unit: 'l' })).toBeNull();
    expect(packageCount(milk.quantity, milk.packageSize)).toBe(2);
  });

  it('exports share text and escaped CSV with selected products', () => {
    const item = { ...createGroceryItem('Oats, "old fashioned"', 300, 'g', 'oats')!, product: { id: 'product', name: 'Brand Oats', source: 'usda' as const, quality: 'label' as const, packageSize: { amount: 500, unit: 'g' } } };
    expect(groceryProductSource(item.product)).toBe('USDA Branded');
    expect(groceryText([item])).toContain('300 g Oats, "old fashioned" — Brand Oats (1 package) [USDA Branded]');
    expect(groceryCsv([item])).toContain('"Oats, ""old fashioned"""');
    expect(groceryCsv([item])).toContain('"product_source"');
    expect(groceryCsv([item])).toContain('"USDA Branded"');
    expect(groceryCsv([item])).toContain('"1"');
  });
});
