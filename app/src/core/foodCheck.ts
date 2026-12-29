import type { Nutrients } from './nutrients';

/** Things that look like typing mistakes in a food a person entered, worded for its serving. They can still save it; labels do round and vary. */
export function foodWarnings(per100g: Nutrients, servingGrams = 100): string[] {
  const out: string[] = [];
  const { calories, protein, carbs, fat, sugar, saturatedFat } = per100g;
  const serving = (n: number) => Math.round((n * servingGrams) / 100);
  if ((protein ?? 0) + (carbs ?? 0) + (fat ?? 0) > 105) out.push('Protein, carbs and fat add up to more than the serving weighs.');
  if (calories !== undefined && protein !== undefined && carbs !== undefined && fat !== undefined) {
    const est = 4 * protein + 4 * carbs + 9 * fat;
    if (Math.abs(calories - est) > Math.max(40, 0.3 * Math.max(calories, est))) {
      out.push(`Protein, carbs and fat come to about ${serving(est)} kcal, but you entered ${serving(calories)}. That can be right for foods with alcohol, a lot of fiber or sugar alcohols.`);
    }
  } else if ((calories ?? 0) > 910) out.push('That is more calories than the same weight of pure fat has.');
  if (sugar !== undefined && carbs !== undefined && sugar > carbs + 0.5) out.push('Sugar is higher than carbs.');
  if (saturatedFat !== undefined && fat !== undefined && saturatedFat > fat + 0.5) out.push('Saturated fat is higher than fat.');
  return out;
}
