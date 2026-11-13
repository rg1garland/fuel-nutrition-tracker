import { describe, expect, it } from 'vitest';
import { targetsForDay } from './trainingTargets';
import type { Workout } from './workouts';

const base = { calories: 2000, protein: 100, carbs: 250, fat: 67 };
const w = (calories?: number): Workout => ({ id: String(Math.random()), date: '2026-11-09', startedAt: 0, sport: 'Running', durationSec: 1800, calories });

describe('training-aware targets', () => {
  it('adds half the reported calories, mostly as carbs, and leaves protein alone', () => {
    const r = targetsForDay(base, [w(600)], 'athlete');
    expect(r).toMatchObject({ extraKcal: 300, trainingKcal: 600 });
    expect(r.targets).toEqual({ calories: 2300, protein: 100, carbs: 306, fat: 75 });
  });
  it('does nothing on Free or Pro', () => {
    for (const p of ['free', 'pro'] as const) expect(targetsForDay(base, [w(600)], p)).toEqual({ targets: base, extraKcal: 0, trainingKcal: 600 });
  });
  it('adds up several workouts and caps the extra', () => {
    expect(targetsForDay(base, [w(1500), w(1500)], 'athlete').extraKcal).toBe(1000);
  });
  it('ignores workouts with no calorie figure', () => {
    expect(targetsForDay(base, [w(undefined)], 'athlete').targets).toBe(base);
  });
});
