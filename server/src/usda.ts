import type { Food, Nutrients, NutrientKey, Serving } from './types.js';

/** USDA FoodData Central nutrient numbers, and the unit our app uses for each. Values arrive per 100 g. */
const NUMBER_TO_KEY: Record<string, NutrientKey> = {
  '208': 'calories', '203': 'protein', '205': 'carbs', '204': 'fat', '291': 'fiber', '269': 'sugar',
  '606': 'saturatedFat', '601': 'cholesterol', '307': 'sodium', '306': 'potassium', '301': 'calcium',
  '303': 'iron', '304': 'magnesium', '309': 'zinc', '305': 'phosphorus', '317': 'selenium', '312': 'copper',
  '315': 'manganese', '314': 'iodine', '320': 'vitaminA', '401': 'vitaminC', '328': 'vitaminD', '323': 'vitaminE',
  '430': 'vitaminK', '404': 'thiamin', '405': 'riboflavin', '406': 'niacin', '415': 'vitaminB6', '417': 'folate',
  '418': 'vitaminB12', '421': 'choline',
};

export interface UsdaNutrient {
  nutrientNumber?: string | number;
  value?: number;
}

export interface UsdaFood {
  fdcId?: number;
  description?: string;
  brandName?: string;
  brandOwner?: string;
  gtinUpc?: string;
  servingSize?: number;
  servingSizeUnit?: string;
  householdServingFullText?: string;
  foodNutrients?: UsdaNutrient[];
}

function titleCase(s: string): string {
  return s.length > 3 && s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s,(-])([a-z])/g, (_m, a: string, b: string) => a + b.toUpperCase()) : s;
}

export function parseUsdaFood(f: UsdaFood): Food | null {
  if (!f.fdcId || !f.description) return null;
  const per100g: Nutrients = {};
  for (const n of f.foodNutrients ?? []) {
    const key = NUMBER_TO_KEY[String(n.nutrientNumber ?? '')];
    if (key && typeof n.value === 'number' && Number.isFinite(n.value) && n.value >= 0) per100g[key] = n.value;
  }
  if (per100g.calories === undefined && per100g.protein === undefined && per100g.carbs === undefined && per100g.fat === undefined) return null;
  const servings: Serving[] = [{ label: '100 g', grams: 100 }];
  const unit = (f.servingSizeUnit ?? '').toLowerCase();
  if (f.servingSize && f.servingSize > 0 && (unit === 'g' || unit === 'grm')) {
    const label = f.householdServingFullText ? `${f.householdServingFullText} (${Math.round(f.servingSize)} g)` : `1 serving (${Math.round(f.servingSize)} g)`;
    servings.push({ label, grams: f.servingSize });
  }
  const brand = f.brandName ?? f.brandOwner;
  return {
    id: `usda:${f.fdcId}`,
    source: 'usda',
    name: titleCase(f.description),
    ...(brand ? { brand: titleCase(brand) } : {}),
    ...(f.gtinUpc ? { barcode: f.gtinUpc } : {}),
    servings,
    per100g,
  };
}

export function parseUsdaSearch(body: unknown): Food[] {
  const list = (body as { foods?: UsdaFood[] } | null)?.foods;
  if (!Array.isArray(list)) return [];
  return list.map(parseUsdaFood).filter((f): f is Food => f !== null);
}
