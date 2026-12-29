import { describe, expect, it } from 'vitest';
import { distance, searchWords, singular, spellings } from './words.js';

describe('singular', () => {
  it.each([['apples', 'apple'], ['grapes', 'grape'], ['berries', 'berry'], ['cookies', 'cookie'], ['pies', 'pie'], ['eggs', 'egg'], ['tomatoes', 'tomato'], ['peaches', 'peach'], ['cheeses', 'cheese'], ['oats', 'oat'], ['dates', 'date']])('%s and %s share a key', (many, one) => {
    expect(singular(many)).toBe(singular(one));
  });
  it('keeps different foods apart and leaves words that only look plural', () => {
    expect(singular('grape')).not.toBe(singular('grapefruit'));
    expect(singular('hummus')).toBe('hummus');
    expect(singular('swiss')).toBe('swiss');
  });
});

describe('search words', () => {
  it('drops a size, but not the only word or an "extra" that belongs to the food', () => {
    expect(searchWords('Extra Large eggs')).toEqual(['eggs']);
    expect(searchWords('large')).toEqual(['large']);
    expect(searchWords('extra virgin olive oil')).toEqual(['extra', 'virgin', 'olive', 'oil']);
  });
  it('looks for both spellings', () => {
    expect(spellings('berries')).toContain('berry');
    expect(spellings('berry')).toContain('berries');
    expect(spellings('eggs')).toContain('egg');
  });
});

describe('distance', () => {
  it('prefers the plain food, sees past a family name, and puts dishes last', () => {
    expect(distance('Egg, whole, raw, fresh', ['egg'])).toBe(0);
    expect(distance('Fish, salmon, raw', ['salmon'])).toBe(0);
    expect(distance('Egg, creamed', ['eggs'])).toBeGreaterThan(0);
    expect(distance('Banana chips', ['banana'])).toBeGreaterThan(distance('Banana, baked', ['banana']));
    expect(distance('Bread, egg', ['egg'])).toBeGreaterThan(distance('Egg burrito', ['egg']));
  });
});
