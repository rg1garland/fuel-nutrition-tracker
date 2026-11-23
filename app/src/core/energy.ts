import { ACTIVITY_FACTORS, restingCalories, type Profile } from './dailyValues';

/** The four kinds of energy the body spends in a day. */
export type EnergyKind = 'resting' | 'activity' | 'exercise' | 'digestion';
export const ENERGY_KINDS: EnergyKind[] = ['resting', 'activity', 'exercise', 'digestion'];
export const ENERGY_LABEL: Record<EnergyKind, string> = {
  resting: 'Resting',
  activity: 'Daily activity',
  exercise: 'Exercise',
  digestion: 'Digestion',
};

export type Expenditure = Record<EnergyKind, number> & { total: number };

/** Share of eaten calories the body uses to digest and absorb food. The usual rough figure is 10%. */
export const DIGESTION_SHARE = 0.1;
/**
 * Highest everyday-movement factor used on a day that has exercise counted separately. The higher activity
 * choices ("hard exercise 6 to 7 days a week") mostly describe workouts, and those are added from the
 * workout itself, so counting both would count the workout twice.
 */
export const MOVEMENT_FACTOR_CAP = ACTIVITY_FACTORS.light;

/**
 * A rough estimate of the day's energy use, split by kind. Needs a profile; without one it returns null.
 * Resting is Mifflin-St Jeor. Daily activity is the part of the activity factor above resting.
 * Exercise is the day's workout calories. Digestion is 10% of what was eaten.
 */
export function estimateExpenditure(profile: Profile | null | undefined, exerciseKcal: number, consumedKcal: number): Expenditure | null {
  if (!profile) return null;
  const resting = restingCalories(profile);
  const exercise = Math.max(0, exerciseKcal);
  const factor = ACTIVITY_FACTORS[profile.activity];
  const activity = resting * ((exercise > 0 ? Math.min(factor, MOVEMENT_FACTOR_CAP) : factor) - 1);
  const digestion = Math.max(0, consumedKcal) * DIGESTION_SHARE;
  const parts = { resting: Math.round(resting), activity: Math.round(activity), exercise: Math.round(exercise), digestion: Math.round(digestion) };
  return { ...parts, total: parts.resting + parts.activity + parts.exercise + parts.digestion };
}

/** Calories left against the day's goal (the goal minus what was eaten). Negative means over. */
export function remainingKcal(goal: number, consumed: number): number {
  return Math.round(goal - consumed);
}

/** Share of a goal reached, held between 0 and 1 so a ring never wraps past full. */
export function fraction(value: number, max: number): number {
  return max > 0 && Number.isFinite(value) ? Math.min(Math.max(value / max, 0), 1) : 0;
}
