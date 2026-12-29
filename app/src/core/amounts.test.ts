import { describe, expect, it } from 'vitest';
import { parseNumber } from '../lib/format';
import { ringLayout } from '../lib/ringLayout';
import { resolveEntries } from './calc';
import { filledText, lastAmounts, mergeFresh, servingText, usualAmount } from './foodList';
import { addMealIngredients, weeklyGroceryNutrition } from './grocery';
import { isWeight, servingAmount } from './servings';
import { snapshotId, snapshotOf } from './snapshots';
import type { Food, LogEntry } from './types';
import { amountShown, amountStored, fmtAmount } from './units';

const milk: Food = { id: 'usda:1', source: 'usda', quality: 'label', name: 'Milk', basis: 'ml', servings: [{ label: '100 ml', grams: 100 }, { label: '1 cup (240 ml)', grams: 240 }], per100g: { calories: 60 } };
const entry = (id: string, loggedAt: number, extra: Partial<LogEntry> = {}): LogEntry => ({ id, date: '2026-12-01', slot: 'lunch', foodId: 'usda:1', grams: 100, loggedAt, ...extra });

describe('foods measured by volume', () => {
  it('are shown and typed in millilitres or fluid ounces', () => {
    expect(fmtAmount(240, 'metric', 'ml')).toBe('240 ml');
    expect(fmtAmount(240, 'us', 'ml')).toBe('8.12 fl oz');
    expect(fmtAmount(240, 'us', undefined)).toBe('8.47 oz');
    expect(amountStored(amountShown(240, 'us', 'ml'), 'us', 'ml')).toBeCloseTo(240, 0);
    expect(servingText(milk)).toBe('1 cup (240 ml)');
    expect(servingAmount({ label: '1 cup (240 ml)', grams: 240, count: 2 })).toBe('2 cups');
    expect(isWeight({ label: '100 ml', grams: 100 })).toBe(true);
  });
  it('do not change days logged before the unit was known', () => {
    const { basis: _basis, ...old } = milk;
    void _basis;
    const snap = snapshotOf(old);
    const id = snapshotId(snap);
    expect(snapshotId(snapshotOf(milk))).not.toBe(id);
    const [got] = resolveEntries([entry('1', 1, { snapshotId: id })], { 'usda:1': milk }, { [id]: snap });
    expect(got.food.basis).toBeUndefined();
    expect(lastAmounts([entry('1', 1, { snapshotId: id })], { 'usda:1': milk }, { [id]: snap }).size).toBe(0);
    expect(mergeFresh({ ...old, servings: [{ label: '1 glass (200 g)', grams: 200 }] }, milk).servings).toEqual(milk.servings);
    expect(mergeFresh(milk, old).basis).toBeUndefined();
  });
  it('go on the grocery list in millilitres and still count', () => {
    let n = 0;
    const items = addMealIngredients([], [{ foodId: 'usda:1', grams: 500 }], { 'usda:1': milk }, () => String(++n));
    expect(items[0].quantity).toEqual({ amount: 500, unit: 'ml' });
    expect(weeklyGroceryNutrition(items)).toMatchObject({ totals: { calories: 300 }, estimatedItems: 1 });
  });
});

describe('the amount offered', () => {
  it('is the latest one logged, else one usual serving', () => {
    const serving = { label: '1 cup (240 ml)', grams: 240, count: 2 };
    const last = lastAmounts([entry('b', 5, { grams: 480, serving }), entry('a', 1)], { 'usda:1': milk }, {});
    expect(usualAmount(milk, last.get('usda:1'))).toEqual({ grams: 480, serving });
    expect(usualAmount(milk)).toEqual({ grams: 240, serving: { ...serving, count: 1 } });
    expect(usualAmount({ ...milk, servings: [{ label: '100 ml', grams: 100 }] })).toEqual({ grams: 100 });
  });
});

describe('merged records', () => {
  it('name the source of the values that were filled in', () => {
    expect(filledText(milk)).toBeNull();
    expect(filledText({ ...milk, filledFrom: [{ quality: 'community', nutrients: ['fiber', 'iron'] }] })).toBe('Fiber and Iron come from Open Food Facts.');
    expect(filledText({ ...milk, filledFrom: [{ quality: 'label', nutrients: ['iron'] }] })).toBe('Iron comes from the USDA label record.');
  });
});

describe('parseNumber', () => {
  it.each([
    ['2,000', '.', 2000], ['2,000', ',', 2], ['12,5', '.', 12.5], ['12,5', ',', 12.5], ['0,125', '.', 0.125],
    ['1,234.5', '.', 1234.5], ['1.234,5', ',', 1234.5], ['1,234,567', ',', 1234567], ['1.234', ',', 1.234], ['1,2,3', '.', undefined], ['', '.', undefined],
  ] as const)('reads "%s" with decimal "%s" as %s', (text, decimal, n) => expect(parseNumber(text, decimal)).toBe(n));
});

describe('ringLayout', () => {
  it('fits every width and text size', () => {
    for (const width of [320, 375, 390, 430]) for (const scale of [0.8, 1, 1.3, 1.5, 2, 3.1]) {
      const { size, wrap } = ringLayout(width, scale);
      expect(size * (wrap ? 2 : 3)).toBeLessThanOrEqual(width - 74);
    }
    expect(ringLayout(390, 1)).toEqual({ size: 104, wrap: false });
    expect(ringLayout(390, 2)).toEqual({ size: 158, wrap: true });
  });
});
