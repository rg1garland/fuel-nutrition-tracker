import { describe, expect, it } from 'vitest';
import { parseUsdaPortions } from './portions.js';

describe('parseUsdaPortions', () => {
  it('uses the portion description when there is one', () => {
    expect(parseUsdaPortions({ foodPortions: [{ portionDescription: '1 medium', gramWeight: 118 }] })).toEqual([{ label: '1 medium (118 g)', grams: 118 }]);
  });
  it('builds a label from amount, unit and modifier, ignoring numeric codes and "undetermined"', () => {
    const out = parseUsdaPortions({
      foodPortions: [
        { amount: 1, measureUnit: { name: 'cup' }, modifier: 'chopped', gramWeight: 128 },
        { amount: 0.5, measureUnit: { name: 'cup' }, modifier: '10205', gramWeight: 64 },
        { amount: 1, measureUnit: { name: 'undetermined' }, modifier: 'slice', gramWeight: 30 },
      ],
    });
    expect(out.map((s) => s.label)).toEqual(['1 cup, chopped (128 g)', '0.5 cup (64 g)', '1 slice (30 g)']);
  });
  it('skips portions with no usable weight or text, repeats, and anything past eight', () => {
    const many = Array.from({ length: 12 }, (_, i) => ({ portionDescription: `${i + 1} piece`, gramWeight: 10 + i }));
    const out = parseUsdaPortions({
      foodPortions: [
        { portionDescription: 'Quantity not specified', gramWeight: 100 },
        { portionDescription: '1 cup', gramWeight: 0 },
        { portionDescription: '1 cup', gramWeight: 9000 },
        { measureUnit: { name: 'undetermined' }, gramWeight: 50 },
        { portionDescription: '1 cup', gramWeight: 240 },
        { portionDescription: '1 cup', gramWeight: 240 },
        ...many,
      ],
    });
    expect(out).toHaveLength(8);
    expect(out[0]).toEqual({ label: '1 cup (240 g)', grams: 240 });
  });
  it('returns nothing for odd input', () => {
    expect(parseUsdaPortions(null)).toEqual([]);
    expect(parseUsdaPortions({ foodPortions: 'x' })).toEqual([]);
  });
});
