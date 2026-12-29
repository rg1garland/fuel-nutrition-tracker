import type { Food, Nutrients } from './types.js';

export type Severity = 'invalid' | 'doubtful';
export interface Issue {
  severity: Severity;
  reason: string;
}

/** Energy from protein, carbohydrate and fat (Atwater factors). Alcohol and fibre make real foods differ a little. */
export function atwaterKcal(n: Nutrients): number | undefined {
  if (n.protein === undefined || n.carbs === undefined || n.fat === undefined) return undefined;
  return 4 * n.protein + 4 * n.carbs + 9 * n.fat;
}

/**
 * Plausibility checks on one food, all per 100 g.
 *  - invalid: impossible numbers (more than 100 g of macros in 100 g, more than pure fat's energy, sugar above carbs, and so on).
 *  - doubtful: no calories at all, or calories far from what the macros add up to. Reference data is exempt, because lab values legitimately differ (alcohol, fibre, sugar alcohols).
 */
export function checkFood(food: Food): Issue[] {
  const n = food.per100g;
  const issues: Issue[] = [];
  const bad = (reason: string) => issues.push({ severity: 'invalid', reason });
  const macroGrams = (n.protein ?? 0) + (n.carbs ?? 0) + (n.fat ?? 0);
  // 100 ml of syrup or honey weighs well over 100 g.
  if (macroGrams > (food.basis === 'ml' ? 150 : 105)) bad('protein, carbs and fat add up to more than 100 g');
  if ((n.calories ?? 0) > 910) bad('more calories than pure fat');
  if (n.sugar !== undefined && n.carbs !== undefined && n.sugar > n.carbs + 0.5) bad('more sugar than carbs');
  if (n.fiber !== undefined && n.carbs !== undefined && n.fiber > n.carbs + 0.5) {
    // European labels list carbs without the fibre, so for Open Food Facts this can be right.
    issues.push({ severity: food.quality === 'community' ? 'doubtful' : 'invalid', reason: 'more fibre than carbs' });
  }
  if (n.saturatedFat !== undefined && n.fat !== undefined && n.saturatedFat > n.fat + 0.5) bad('more saturated fat than fat');
  if ((n.sodium ?? 0) > 40_000) bad('more sodium than pure salt');
  if (n.calories === undefined && macroGrams === 0) bad('no energy values');
  else if (n.calories === undefined) issues.push({ severity: 'doubtful', reason: 'no calories listed, so it would be logged as nothing' });

  if (food.quality !== 'verified' && n.calories !== undefined) {
    const est = atwaterKcal(n);
    if (est !== undefined && Math.abs(n.calories - est) > Math.max(40, 0.3 * Math.max(n.calories, est))) {
      issues.push({ severity: 'doubtful', reason: `calories (${Math.round(n.calories)}) do not match the macros (about ${Math.round(est)})` });
    }
  }
  return issues;
}

/** Drops servings with an impossible weight; the 100 g serving is always kept. */
export function cleanServings(food: Food): Food {
  const servings = food.servings.filter((s, i) => i === 0 || (Number.isFinite(s.grams) && s.grams > 0 && s.grams <= 5000));
  return servings.length === food.servings.length ? food : { ...food, servings };
}

/** For search lists: nothing impossible or doubtful. */
export function keepForSearch(food: Food): Food | null {
  return checkFood(food).length === 0 ? cleanServings(food) : null;
}

/** For a scanned barcode the person is holding the package, so only impossible foods are refused. */
export function keepForBarcode(food: Food): Food | null {
  return checkFood(food).some((i) => i.severity === 'invalid') ? null : cleanServings(food);
}
