import { MACRO_KEYS, MICRO_KEYS, type NutrientKey } from './nutrients';

export type Plan = 'free' | 'pro' | 'athlete';
export type Feature = 'allNutrients' | 'trainingImport' | 'aiReport' | 'trainingTargets';

const FEATURES: Record<Feature, Plan[]> = {
  allNutrients: ['pro', 'athlete'],
  trainingImport: ['pro', 'athlete'],
  aiReport: ['pro', 'athlete'],
  trainingTargets: ['athlete'],
};

export function can(plan: Plan, feature: Feature): boolean {
  return FEATURES[feature].includes(plan);
}

/** What the Free plan shows: the four macros plus six common nutrients. */
export const FREE_NUTRIENTS: NutrientKey[] = [
  ...MACRO_KEYS,
  'fiber',
  'sugar',
  'sodium',
  'calcium',
  'iron',
  'vitaminC',
];

/** Most nutrients a person can pin. The same on every plan. */
export const MAX_PRIORITY = 5;

/**
 * Micronutrients to show. Priority nutrients come first, in the order the person chose, on every plan.
 * Free shows its usual set plus anything pinned; paid plans show everything.
 */
export function visibleMicroKeys(plan: Plan, priority: NutrientKey[] = []): NutrientKey[] {
  const picked = priority.filter((k, i) => MICRO_KEYS.includes(k) && priority.indexOf(k) === i);
  const base = can(plan, 'allNutrients') ? MICRO_KEYS : MICRO_KEYS.filter((k) => FREE_NUTRIENTS.includes(k) || picked.includes(k));
  return [...picked.filter((k) => base.includes(k)), ...base.filter((k) => !picked.includes(k))];
}
