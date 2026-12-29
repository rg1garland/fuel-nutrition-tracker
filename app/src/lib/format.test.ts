import { describe, expect, it } from 'vitest';
import { fmt, parseNumber, slotForHour } from './format';

describe('format', () => {
  it('fmt rounds by size', () => {
    expect(fmt(1234.5)).toBe('1235');
    expect(fmt(12.34)).toBe('12.3');
    expect(fmt(1.236)).toBe('1.24');
    expect(fmt(0)).toBe('0');
    expect(fmt(undefined)).toBe('—');
    expect(fmt(NaN)).toBe('—');
  });
  it('parseNumber accepts commas and rejects junk', () => {
    expect(parseNumber(' 12,5 ')).toBe(12.5);
    expect(parseNumber('')).toBeUndefined();
    expect(parseNumber('abc')).toBeUndefined();
  });
  it('picks a slot by hour', () => {
    expect([slotForHour(7), slotForHour(12), slotForHour(18), slotForHour(23)]).toEqual(['breakfast', 'lunch', 'dinner', 'snack']);
  });
});
