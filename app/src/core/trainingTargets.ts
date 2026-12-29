import { can, type Plan } from './plans';
import { trainingKcalForGoal, type PlannedSession } from './trainingPlan';
import type { Targets } from './types';
import type { Workout } from './workouts';

/** Share of a watch's calorie estimate that is added to the day's goal. Watches tend to overstate, so this is deliberately under 100%. */
export const EAT_BACK = 0.5;
export const MAX_EXTRA_KCAL = 1000;

export interface DayTargets {
  targets: Targets;
  /** Calories added to today's goal because of training. 0 when nothing applies. */
  extraKcal: number;
  /** Reported training calories before the share was applied. */
  trainingKcal: number;
}

/**
 * Athlete plan only. Adds part of the day's reported training calories to the calorie goal and puts
 * the extra into carbs (75%) and fat (25%). Protein stays the same. Workouts with no calorie figure add nothing.
 */
export function targetsForDay(base: Targets, workouts: Workout[], plan: Plan, trainingKcalOverride?: number): DayTargets {
  const trainingKcal = trainingKcalOverride ?? workouts.reduce((a, w) => a + (w.calories ?? 0), 0);
  if (!can(plan, 'trainingTargets') || trainingKcal <= 0) return { targets: base, extraKcal: 0, trainingKcal };
  const extraKcal = Math.min(MAX_EXTRA_KCAL, Math.round((trainingKcal * EAT_BACK) / 10) * 10);
  if (extraKcal <= 0) return { targets: base, extraKcal: 0, trainingKcal };
  return {
    targets: {
      calories: base.calories + extraKcal,
      protein: base.protein,
      carbs: base.carbs + Math.round((extraKcal * 0.75) / 4),
      fat: base.fat + Math.round((extraKcal * 0.25) / 9),
    },
    extraKcal,
    trainingKcal,
  };
}

export function averageTargetsForDates(
  base: Targets,
  dates: string[],
  workouts: Workout[],
  trainingPlan: PlannedSession[],
  plan: Plan,
  today: string,
  weightKg?: number,
): Targets {
  if (dates.length === 0) return base;
  const total = dates.reduce((sum, date) => {
    const dayWorkouts = workouts.filter((workout) => workout.date === date);
    const trainingKcal = trainingKcalForGoal(date, trainingPlan, workouts, today, weightKg);
    const daily = targetsForDay(base, dayWorkouts, plan, trainingKcal).targets;
    return {
      calories: sum.calories + daily.calories,
      protein: sum.protein + daily.protein,
      carbs: sum.carbs + daily.carbs,
      fat: sum.fat + daily.fat,
    };
  }, { calories: 0, protein: 0, carbs: 0, fat: 0 });
  return {
    calories: total.calories / dates.length,
    protein: total.protein / dates.length,
    carbs: total.carbs / dates.length,
    fat: total.fat / dates.length,
  };
}
