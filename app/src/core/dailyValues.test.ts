import { describe, expect, it } from 'vitest';
import { dailyValues, isValidProfile, restingCalories, targetsFromProfile, type Profile } from './dailyValues';
import { DEFAULT_TARGETS } from './types';

const woman: Profile = { sex: 'female', age: 35, weightKg: 65, heightCm: 165, activity: 'moderate', goal: 'maintain' };
const man: Profile = { sex: 'male', age: 40, weightKg: 85, heightCm: 180, activity: 'light', goal: 'maintain' };

describe('targetsFromProfile', () => {
  it('matches Mifflin-St Jeor for a known case', () => {
    expect(restingCalories(woman)).toBeCloseTo(10 * 65 + 6.25 * 165 - 5 * 35 - 161);
    expect(targetsFromProfile(woman).calories).toBe(2090);
  });
  it('macros add back up to the calories (within rounding)', () => {
    for (const p of [woman, man, { ...woman, goal: 'lose' as const }, { ...man, goal: 'gain' as const }]) {
      const t = targetsFromProfile(p);
      expect(Math.abs(t.protein * 4 + t.carbs * 4 + t.fat * 9 - t.calories)).toBeLessThan(15);
    }
  });
  it('lose is lower and gain is higher than maintain', () => {
    const m = targetsFromProfile(man).calories;
    expect(targetsFromProfile({ ...man, goal: 'lose' }).calories).toBeLessThan(m);
    expect(targetsFromProfile({ ...man, goal: 'gain' }).calories).toBeGreaterThan(m);
  });
  it('never goes below the calorie floor', () => {
    const small: Profile = { sex: 'female', age: 80, weightKg: 40, heightCm: 140, activity: 'sedentary', goal: 'lose' };
    expect(targetsFromProfile(small).calories).toBe(1200);
    expect(targetsFromProfile({ ...small, sex: 'male' }).calories).toBe(1500);
  });
  it('asks for more protein when losing or gaining', () => {
    expect(targetsFromProfile({ ...man, goal: 'lose' }).protein).toBeGreaterThan(targetsFromProfile(man).protein);
  });
});

describe('isValidProfile', () => {
  it('rejects missing, out-of-range and unknown values', () => {
    expect(isValidProfile(woman)).toBe(true);
    expect(isValidProfile(null)).toBe(false);
    expect(isValidProfile({ ...woman, age: 10 })).toBe(false);
    expect(isValidProfile({ ...woman, weightKg: 5 })).toBe(false);
    expect(isValidProfile({ ...woman, activity: 'x' as never })).toBe(false);
    expect(isValidProfile({ sex: 'male' })).toBe(false);
  });
});

describe('dailyValues', () => {
  it('without a profile uses the FDA values and the person\'s own calorie and macro targets', () => {
    const dv = dailyValues(DEFAULT_TARGETS, null);
    expect(dv.iron).toBe(18);
    expect(dv.vitaminC).toBe(90);
    expect(dv.calories).toBe(2000);
    expect(dv.sugar).toBeUndefined();
  });
  it('personalizes by sex and age', () => {
    expect(dailyValues(DEFAULT_TARGETS, woman).iron).toBe(18);
    expect(dailyValues(DEFAULT_TARGETS, { ...woman, age: 60 }).iron).toBe(8);
    expect(dailyValues(DEFAULT_TARGETS, man).iron).toBe(8);
    expect(dailyValues(DEFAULT_TARGETS, man).zinc).toBe(11);
    expect(dailyValues(DEFAULT_TARGETS, woman).zinc).toBe(8);
    expect(dailyValues(DEFAULT_TARGETS, { ...woman, age: 75 }).vitaminD).toBe(20);
    expect(dailyValues(DEFAULT_TARGETS, woman).vitaminD).toBe(15);
    expect(dailyValues(DEFAULT_TARGETS, { ...man, age: 17 }).calcium).toBe(1300);
    expect(dailyValues(DEFAULT_TARGETS, { ...woman, age: 55 }).calcium).toBe(1200);
  });
  it('scales fiber and saturated fat with calories', () => {
    const dv = dailyValues({ ...DEFAULT_TARGETS, calories: 2500 }, man);
    expect(dv.fiber).toBe(35);
    expect(dv.saturatedFat).toBe(28);
  });
  it('ignores an invalid profile', () => {
    expect(dailyValues(DEFAULT_TARGETS, { ...woman, age: 3 })).toEqual(dailyValues(DEFAULT_TARGETS, null));
  });
});
