import { describe, expect, it } from 'vitest';
import { addDays, dateKey, dayTotals, entriesForDate, groupBySlot, macroSplit, nutrientsForGrams, percentOf, resolveEntries } from './calc';
import type { Food, LogEntry } from './types';

const oats: Food = { id: 'custom:oats', source: 'custom', name: 'Oats', servings: [{ label: '100 g', grams: 100 }], per100g: { calories: 380, protein: 13, carbs: 67, fat: 7, iron: 4.3 } };
const entry = (id: string, date: string, grams: number, slot: LogEntry['slot'] = 'breakfast', loggedAt = 1): LogEntry => ({ id, date, slot, foodId: oats.id, grams, loggedAt });

describe('nutrientsForGrams', () => {
  it('scales per-100 g values', () => {
    const n = nutrientsForGrams(oats, 50);
    expect(n.calories).toBe(190);
    expect(n.iron).toBeCloseTo(2.15);
  });
  it('leaves unreported nutrients missing instead of zero', () => {
    expect('vitaminD' in nutrientsForGrams(oats, 50)).toBe(false);
  });
  it('treats negative grams as zero', () => {
    expect(nutrientsForGrams(oats, -10).calories).toBe(0);
  });
});

describe('day totals', () => {
  const foods = { [oats.id]: oats };
  it('adds up only the chosen day and skips foods that are gone', () => {
    const entries = [entry('1', '2026-11-06', 100), entry('2', '2026-11-06', 50), entry('3', '2026-11-05', 500), { ...entry('4', '2026-11-06', 100), foodId: 'gone' }];
    const totals = dayTotals(resolveEntries(entriesForDate(entries, '2026-11-06'), foods));
    expect(totals.calories).toBe(570);
    expect(totals.protein).toBeCloseTo(19.5);
  });
  it('groups by slot in logged order', () => {
    const r = resolveEntries([entry('b', 'd', 1, 'lunch', 5), entry('a', 'd', 1, 'lunch', 2), entry('c', 'd', 1, 'dinner', 1)], foods);
    const g = groupBySlot(r);
    expect(g.lunch.map((x) => x.entry.id)).toEqual(['a', 'b']);
    expect(g.breakfast).toEqual([]);
  });
});

describe('helpers', () => {
  it('percentOf rounds and returns null without a target', () => {
    expect(percentOf(150, 200)).toBe(75);
    expect(percentOf(10, 0)).toBeNull();
    expect(percentOf(undefined, 100)).toBeNull();
  });
  it('macroSplit uses 4/4/9 and sums to 1', () => {
    const s = macroSplit({ protein: 25, carbs: 25, fat: 11.11 })!;
    expect(s.protein + s.carbs + s.fat).toBeCloseTo(1);
    expect(macroSplit({})).toBeNull();
  });
  it('dateKey and addDays cross month and year edges', () => {
    expect(dateKey(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
});
