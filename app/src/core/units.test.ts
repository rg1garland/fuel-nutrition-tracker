import { describe, expect, it } from 'vitest';
import { fmtDistance, fmtMass, heightFromCm, heightToCm, massFromGrams, massToGrams, profileRanges, weightFromKg, weightToKg } from './units';

describe('units', () => {
  it('converts body weight both ways without drifting', () => {
    expect(weightToKg(180, 'us')).toBeCloseTo(81.647, 3);
    expect(weightFromKg(weightToKg(180, 'us'), 'us')).toBe(180);
    expect(weightFromKg(weightToKg(154.3, 'us'), 'us')).toBe(154.3);
    expect(weightToKg(70, 'metric')).toBe(70);
    expect(weightFromKg(70, 'metric')).toBe(70);
  });
  it('converts height both ways', () => {
    expect(heightToCm(70, 'us')).toBe(177.8);
    expect(heightFromCm(177.8, 'us')).toBe(70);
    expect(heightFromCm(heightToCm(69.5, 'us'), 'us')).toBe(69.5);
    expect(heightToCm(175, 'metric')).toBe(175);
  });
  it('converts food amounts', () => {
    expect(massFromGrams(100, 'us')).toBe(3.53);
    expect(massToGrams(1, 'us')).toBeCloseTo(28.35, 2);
    expect(massFromGrams(100, 'metric')).toBe(100);
    expect(fmtMass(100, 'us')).toBe('3.53 oz');
    expect(fmtMass(250, 'us')).toBe('8.82 oz');
    expect(fmtMass(400, 'us')).toBe('14.1 oz');
    expect(fmtMass(125.4, 'metric')).toBe('125 g');
  });
  it('formats distance', () => {
    expect(fmtDistance(5000, 'metric')).toBe('5.0 km');
    expect(fmtDistance(5000, 'us')).toBe('3.1 mi');
  });
  it('gives the accepted profile ranges in the chosen units', () => {
    expect(profileRanges('metric')).toEqual({ weight: [30, 400], height: [120, 250] });
    expect(profileRanges('us')).toEqual({ weight: [67, 881], height: [48, 98] });
  });
});
