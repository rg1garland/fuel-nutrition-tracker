import type { Food, FoodOrigin, FoodQuality, Nutrients, NutrientKey, Serving } from './types.js';

/** USDA FoodData Central nutrient numbers, and the unit our app uses for each. Values arrive per 100 g. */
const NUMBER_TO_KEY: Record<string, NutrientKey> = {
  '208': 'calories', '203': 'protein', '205': 'carbs', '204': 'fat', '291': 'fiber', '293': 'fiber', '269': 'sugar', '269.3': 'sugar',
  '606': 'saturatedFat', '601': 'cholesterol', '307': 'sodium', '306': 'potassium', '301': 'calcium',
  '303': 'iron', '304': 'magnesium', '309': 'zinc', '305': 'phosphorus', '317': 'selenium', '312': 'copper',
  '315': 'manganese', '314': 'iodine', '320': 'vitaminA', '401': 'vitaminC', '328': 'vitaminD', '323': 'vitaminE',
  '430': 'vitaminK', '404': 'thiamin', '405': 'riboflavin', '406': 'niacin', '415': 'vitaminB6', '417': 'folate', '435': 'folate',
  '418': 'vitaminB12', '421': 'choline',
};
/** When USDA lists a nutrient twice, the higher number wins. Folate targets are in dietary folate equivalents (435), so those beat total folate (417). */
const PRIORITY: Record<string, number> = { '269': 1, '435': 1 };
const CALORIE_PRIORITY: Record<string, number> = { '208': 4, '957': 3, '958': 2, '268': 1 };

/** The nutrient a USDA number stands for in this app, if any. */
export const nutrientKey = (number: string): NutrientKey | undefined => NUMBER_TO_KEY[number] ?? (number in CALORIE_PRIORITY ? 'calories' : undefined);

export interface UsdaNutrient {
  nutrientNumber?: string | number;
  value?: number;
}

export interface UsdaFood {
  fdcId?: number;
  dataType?: string;
  description?: string;
  brandName?: string;
  brandOwner?: string;
  gtinUpc?: string;
  servingSize?: number;
  servingSizeUnit?: string;
  householdServingFullText?: string;
  publishedDate?: string;
  foodNutrients?: UsdaNutrient[];
}

function titleCase(s: string): string {
  return s.length > 3 && s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s,(-])([a-z])/g, (_m, a: string, b: string) => a + b.toUpperCase()) : s;
}

/** Foundation, SR Legacy and survey (FNDDS) foods are reference data the USDA measured, calculated or averaged; Branded foods are label values. */
export function usdaQuality(dataType: string | undefined, hasBrand: boolean): FoodQuality {
  const t = (dataType ?? '').toLowerCase();
  if (t.startsWith('foundation') || t.startsWith('sr legacy') || t.startsWith('survey')) return 'verified';
  if (t.startsWith('branded')) return 'label';
  return hasBrand ? 'label' : 'verified';
}

function originOf(f: UsdaFood): FoodOrigin | undefined {
  const t = (f.dataType ?? '').toLowerCase();
  const dataset = t.startsWith('foundation') ? 'foundation' : t.startsWith('sr legacy') ? 'sr_legacy' : t.startsWith('survey') ? 'survey' : t.startsWith('branded') ? 'branded' : undefined;
  const release = /^\d{4}-\d{2}/.test(f.publishedDate ?? '') ? f.publishedDate : undefined;
  return dataset && { dataset, ...(release ? { release } : {}) };
}

export function parseUsdaFood(f: UsdaFood): Food | null {
  if (!f.fdcId || !f.description) return null;
  const per100g: Nutrients = {};
  let caloriesPriority = 0;
  const taken: Partial<Record<NutrientKey, number>> = {};
  for (const n of f.foodNutrients ?? []) {
    const number = String(n.nutrientNumber ?? '');
    const key = nutrientKey(number);
    if (!key || typeof n.value !== 'number' || !Number.isFinite(n.value) || n.value < 0) continue;
    if (key === 'calories') {
      const priority = CALORIE_PRIORITY[number] ?? 0;
      if (priority < caloriesPriority) continue;
      caloriesPriority = priority;
      per100g.calories = number === '268' ? n.value / 4.184 : n.value;
    } else {
      const priority = PRIORITY[number] ?? 0;
      if (priority < (taken[key] ?? 0)) continue;
      taken[key] = priority;
      per100g[key] = n.value;
    }
  }
  if (per100g.calories === undefined && per100g.protein === undefined && per100g.carbs === undefined && per100g.fat === undefined) return null;
  const unit = (f.servingSizeUnit ?? '').toLowerCase();
  // USDA lists branded drinks per 100 ml, with the serving in ml.
  const basis = unit === 'ml' || unit === 'mlt' ? 'ml' : 'g';
  const servings: Serving[] = [{ label: `100 ${basis}`, grams: 100 }];
  if (f.servingSize && f.servingSize > 0 && (basis === 'ml' || unit === 'g' || unit === 'grm')) {
    const label = f.householdServingFullText ? `${f.householdServingFullText} (${Math.round(f.servingSize)} ${basis})` : `1 serving (${Math.round(f.servingSize)} ${basis})`;
    servings.push({ label, grams: f.servingSize });
  }
  const brand = f.brandName ?? f.brandOwner;
  const origin = originOf(f);
  return {
    id: `usda:${f.fdcId}`,
    source: 'usda',
    quality: usdaQuality(f.dataType, Boolean(brand)),
    name: titleCase(f.description.replace(/\s*\(Includes foods for USDA's Food Distribution Program\)/i, '')),
    ...(brand ? { brand: titleCase(brand) } : {}),
    ...(f.gtinUpc ? { barcode: f.gtinUpc } : {}),
    servings,
    per100g,
    ...(basis === 'ml' ? { basis } : {}),
    ...(origin ? { origin } : {}),
  };
}

export function parseUsdaSearch(body: unknown): Food[] {
  const list = (body as { foods?: UsdaFood[] } | null)?.foods;
  if (!Array.isArray(list)) return [];
  return list.map(parseUsdaFood).filter((f): f is Food => f !== null);
}
