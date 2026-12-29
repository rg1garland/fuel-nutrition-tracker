import { describe, expect, it } from 'vitest';
import type { Food, FoodQuality } from './types.js';
import { rankSearch } from './rank.js';

const f = (id: string, name: string, quality: FoodQuality, extra: Partial<Food> = {}): Food => ({
  id, source: quality === 'community' ? 'off' : 'usda', quality, name,
  servings: [{ label: '100 g', grams: 100 }], per100g: { calories: 100, protein: 5, carbs: 10, fat: 2 }, ...extra,
});
const ids = (list: Food[]) => list.map((x) => x.id);

describe('rankSearch', () => {
  it('puts verified reference foods first for a plain food word', () => {
    const out = rankSearch('banana', [
      f('c', 'Banana chips', 'community'),
      f('b', 'Banana chips', 'label', { brand: 'Acme' }),
      f('v', 'Bananas, raw', 'verified'),
    ]);
    expect(ids(out)).toEqual(['v', 'b', 'c']);
  });

  it('puts a brand’s products first when the query names a brand', () => {
    const out = rankSearch('quaker oats', [
      f('v', 'Oats, rolled', 'verified'),
      f('q', 'Old Fashioned Oats', 'label', { brand: 'Quaker' }),
    ]);
    expect(ids(out)).toEqual(['q', 'v']);
  });

  it('does not treat a food word that is also in a brand as a brand search', () => {
    const out = rankSearch('oats', [
      f('q', 'Instant Oats', 'label', { brand: 'Quaker Oats' }),
      f('v', 'Oats, rolled', 'verified'),
    ]);
    expect(ids(out)).toEqual(['v', 'q']);
  });

  it('promotes rolled, whole, and steel-cut oats for a broad oats query', () => {
    const out = rankSearch('oats', [
      f('bread', 'Oat Bread, Oat', 'label'),
      f('cookies', 'Oat Breakfast Cookies, Oat', 'label'),
      f('coffee', 'Oat Latte Cold Coffee + Oat Milk, Oat Latte', 'label'),
      f('steel', 'Steel Cut Oats', 'verified'),
      f('rolled', 'Oats, rolled', 'verified'),
      f('whole', 'Whole oats', 'verified'),
    ]);
    expect(ids(out).slice(0, 3)).toEqual(expect.arrayContaining(['steel', 'rolled', 'whole']));
    expect(ids(out).slice(3)).toEqual(['bread', 'cookies', 'coffee']);
  });

  it('puts the product with a typed barcode first', () => {
    const out = rankSearch('0012345678905', [
      f('a', 'Cereal', 'verified'),
      f('b', 'Cereal bar', 'label', { barcode: '12345678905' }),
    ]);
    expect(out[0]?.id).toBe('b');
  });

  it('puts whole-word name matches above loose matches', () => {
    const out = rankSearch('rice', [
      f('l', 'Cereal', 'verified', { brand: 'Rice Co' }),
      f('w', 'Rice, white', 'label'),
    ]);
    expect(ids(out)).toEqual(['w', 'l']);
  });

  it('sinks records with no calories or missing macros', () => {
    const out = rankSearch('milk', [
      f('thin', 'Milk', 'verified', { per100g: { protein: 3 } }),
      f('ok', 'Milk, whole', 'community'),
    ]);
    expect(ids(out)).toEqual(['ok', 'thin']);
  });

  it('treats singular and plural alike and puts the plain food before dishes made with it', () => {
    const list = [f('pie', 'Pie, apple', 'verified'), f('juice', 'Apple cider', 'verified'), f('raw', 'Apples, raw, with skin', 'verified')];
    expect(ids(rankSearch('apple', list))[0]).toBe('raw');
    expect(ids(rankSearch('apples', list))[0]).toBe('raw');
  });

  it('keeps the original order for equal matches and ignores empty queries', () => {
    const list = [f('1', 'Apple', 'verified'), f('2', 'Apple', 'verified')];
    expect(ids(rankSearch('apple', list))).toEqual(['1', '2']);
    expect(ids(rankSearch('  ', list))).toEqual(['1', '2']);
  });
});
