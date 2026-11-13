import type { Nutrients } from './nutrients';
import type { Targets } from './types';

/** What the home-screen widget shows. Kept tiny on purpose: no food names, nothing personal. */
export interface WidgetSnapshot {
  date: string;
  calories: number;
  calorieGoal: number;
  protein: number;
  proteinGoal: number;
  carbs: number;
  carbsGoal: number;
  fat: number;
  fatGoal: number;
}

const r1 = (n: number | undefined) => Math.round((n ?? 0) * 10) / 10;

export function buildWidgetSnapshot(date: string, totals: Nutrients, targets: Targets): WidgetSnapshot {
  return {
    date,
    calories: Math.round(totals.calories ?? 0),
    calorieGoal: targets.calories,
    protein: r1(totals.protein),
    proteinGoal: targets.protein,
    carbs: r1(totals.carbs),
    carbsGoal: targets.carbs,
    fat: r1(totals.fat),
    fatGoal: targets.fat,
  };
}
