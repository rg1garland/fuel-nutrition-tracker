import { describe, expect, it } from 'vitest';
import { restingCalories, type Profile } from './dailyValues';
import { DIGESTION_SHARE, estimateExpenditure, fraction, remainingKcal } from './energy';

const p: Profile = { sex: 'male', age: 30, weightKg: 80, heightCm: 180, activity: 'moderate', goal: 'maintain' };

describe('estimateExpenditure', () => {
  it('needs a profile', () => expect(estimateExpenditure(null, 0, 0)).toBeNull());
  it('splits a rest day into resting, activity and digestion', () => {
    const e = estimateExpenditure(p, 0, 2000)!;
    expect(e.resting).toBe(Math.round(restingCalories(p)));
    expect(Math.abs(e.activity + e.digestion - restingCalories(p) * 0.55)).toBeLessThanOrEqual(1);
    expect(e.exercise).toBe(0);
    expect(e.digestion).toBe(2000 * DIGESTION_SHARE);
    expect(e.total).toBe(e.resting + e.activity + e.exercise + e.digestion);
  });
  it('adds workout calories without counting hard training twice', () => {
    const hard: Profile = { ...p, activity: 'veryActive' };
    const rest = estimateExpenditure(hard, 0, 0)!;
    const trained = estimateExpenditure(hard, 600, 0)!;
    expect(trained.exercise).toBe(600);
    expect(trained.activity).toBeLessThan(rest.activity);
    // 600 kcal is less than this activity level already assumes, so the day's total stays the same.
    expect(trained.total).toBe(rest.total);
    expect(estimateExpenditure(hard, 1500, 0)!.activity).toBe(Math.round(restingCalories(hard) * 0.375));
  });
  it('does not add digestion on top of the activity level, which already includes it', () => {
    expect(Math.abs(estimateExpenditure(p, 0, 2700)!.total - restingCalories(p) * 1.55)).toBeLessThanOrEqual(2);
  });
  it('never drops when a workout is logged', () => {
    for (const activity of ['light', 'moderate', 'veryActive'] as const) {
      let last = 0;
      for (const kcal of [0, 50, 100, 300, 600, 1200]) {
        const { total } = estimateExpenditure({ ...p, activity }, kcal, 2000)!;
        expect(total).toBeGreaterThanOrEqual(last - 2);
        last = total;
      }
    }
  });
  it('never goes negative', () => {
    const e = estimateExpenditure(p, -50, -100)!;
    expect(e.exercise).toBe(0);
    expect(e.digestion).toBe(0);
  });
});

describe('remainingKcal and fraction', () => {
  it('is the goal minus what was eaten', () => {
    expect(remainingKcal(2340, 0)).toBe(2340);
    expect(remainingKcal(2000, 2150)).toBe(-150);
  });
  it('holds ring fractions between 0 and 1', () => {
    expect(fraction(50, 100)).toBe(0.5);
    expect(fraction(500, 100)).toBe(1);
    expect(fraction(-5, 100)).toBe(0);
    expect(fraction(5, 0)).toBe(0);
  });
});
