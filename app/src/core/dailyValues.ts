import { NUTRIENTS, type NutrientKey } from './nutrients';
import type { Targets } from './types';

export type Sex = 'female' | 'male';
export type Activity = 'sedentary' | 'light' | 'moderate' | 'active' | 'veryActive';
export type Goal = 'lose' | 'maintain' | 'gain';

/** What we ask for to personalize targets. All of it is optional and stays on the person's account. */
export interface Profile {
  sex: Sex;
  age: number;
  weightKg: number;
  heightCm: number;
  activity: Activity;
  goal: Goal;
}

export const ACTIVITY_FACTORS: Record<Activity, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  veryActive: 1.9,
};

export const ACTIVITY_LABELS: Record<Activity, string> = {
  sedentary: 'Little or no exercise',
  light: 'Light exercise 1 to 3 days a week',
  moderate: 'Moderate exercise 3 to 5 days a week',
  active: 'Hard exercise 6 to 7 days a week',
  veryActive: 'Very hard exercise or a physical job',
};

export function isValidProfile(p: Partial<Profile> | null | undefined): p is Profile {
  if (!p) return false;
  return (
    (p.sex === 'female' || p.sex === 'male') &&
    typeof p.age === 'number' && p.age >= 14 && p.age <= 110 &&
    typeof p.weightKg === 'number' && p.weightKg >= 30 && p.weightKg <= 400 &&
    typeof p.heightCm === 'number' && p.heightCm >= 120 && p.heightCm <= 250 &&
    p.activity !== undefined && p.activity in ACTIVITY_FACTORS &&
    (p.goal === 'lose' || p.goal === 'maintain' || p.goal === 'gain')
  );
}

/** Resting energy, Mifflin-St Jeor. */
export function restingCalories(p: Profile): number {
  return 10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age + (p.sex === 'male' ? 5 : -161);
}

/**
 * Daily calorie and macro targets from a profile. These are general estimates for planning, not advice.
 * Losing aims about 15% under, gaining about 10% over, and calories never go below 1,200 (women) or 1,500 (men).
 */
export function targetsFromProfile(p: Profile): Targets {
  const maintenance = restingCalories(p) * ACTIVITY_FACTORS[p.activity];
  const adjusted = p.goal === 'lose' ? maintenance * 0.85 : p.goal === 'gain' ? maintenance * 1.1 : maintenance;
  const floor = p.sex === 'male' ? 1500 : 1200;
  const calories = Math.round(Math.max(adjusted, floor) / 10) * 10;
  const proteinPerKg = p.goal === 'maintain' ? 1.2 : 1.6;
  const protein = Math.round(Math.max(proteinPerKg * p.weightKg, (0.1 * calories) / 4));
  const fat = Math.round((0.3 * calories) / 9);
  const carbs = Math.max(0, Math.round((calories - protein * 4 - fat * 9) / 4));
  return { calories, protein, carbs, fat };
}

type Band = [maxAge: number, female: number, male: number];

/** Recommended intakes by age band (NIH Office of Dietary Supplements, 2024 tables). Bands are "up to and including". */
const RDA: Partial<Record<NutrientKey, Band[]>> = {
  calcium: [[18, 1300, 1300], [50, 1000, 1000], [70, 1200, 1000], [200, 1200, 1200]],
  iron: [[18, 15, 11], [50, 18, 8], [200, 8, 8]],
  magnesium: [[18, 360, 410], [30, 310, 400], [200, 320, 420]],
  zinc: [[18, 9, 11], [200, 8, 11]],
  potassium: [[18, 2300, 3000], [200, 2600, 3400]],
  phosphorus: [[18, 1250, 1250], [200, 700, 700]],
  selenium: [[200, 55, 55]],
  copper: [[18, 0.89, 0.89], [200, 0.9, 0.9]],
  manganese: [[18, 1.6, 2.2], [200, 1.8, 2.3]],
  iodine: [[200, 150, 150]],
  vitaminA: [[200, 700, 900]],
  vitaminC: [[18, 65, 75], [200, 75, 90]],
  vitaminD: [[70, 15, 15], [200, 20, 20]],
  vitaminE: [[200, 15, 15]],
  vitaminK: [[18, 75, 75], [200, 90, 120]],
  thiamin: [[18, 1.0, 1.2], [200, 1.1, 1.2]],
  riboflavin: [[18, 1.0, 1.3], [200, 1.1, 1.3]],
  niacin: [[200, 14, 16]],
  vitaminB6: [[18, 1.2, 1.3], [50, 1.3, 1.3], [200, 1.5, 1.7]],
  folate: [[200, 400, 400]],
  vitaminB12: [[200, 2.4, 2.4]],
  choline: [[18, 400, 550], [200, 425, 550]],
};

function lookup(bands: Band[], age: number, sex: Sex): number {
  const band = bands.find((b) => age <= b[0]) ?? bands[bands.length - 1];
  return sex === 'male' ? band[2] : band[1];
}

/**
 * Daily amount to measure each nutrient against.
 * Without a profile this is the FDA Daily Value (2,000 calorie diet). With one, calories and macros come from the
 * person's own targets, fiber is 14 g per 1,000 calories, saturated fat is under 10% of calories, and vitamins and
 * minerals use age- and sex-specific recommended intakes. Pregnancy and breastfeeding are not covered.
 */
export function dailyValues(targets: Targets, profile?: Profile | null): Partial<Record<NutrientKey, number>> {
  const out: Partial<Record<NutrientKey, number>> = {};
  for (const n of NUTRIENTS) if ('dv' in n && n.dv !== undefined) out[n.key] = n.dv;
  out.calories = targets.calories;
  out.protein = targets.protein;
  out.carbs = targets.carbs;
  out.fat = targets.fat;
  if (!isValidProfile(profile)) return out;
  out.fiber = Math.round((14 * targets.calories) / 1000);
  out.saturatedFat = Math.round((0.1 * targets.calories) / 9);
  for (const [key, bands] of Object.entries(RDA) as [NutrientKey, Band[]][]) {
    out[key] = lookup(bands, profile.age, profile.sex);
  }
  return out;
}
