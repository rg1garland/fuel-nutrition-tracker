import type { Food, Nutrients, NutrientKey, Serving } from './types.js';

/** Open Food Facts reports everything in grams per 100 g. [our key, OFF field, multiplier into our unit]. */
const FIELDS: [NutrientKey, string, number][] = [
  ['protein', 'proteins_100g', 1], ['carbs', 'carbohydrates_100g', 1], ['fat', 'fat_100g', 1],
  ['fiber', 'fiber_100g', 1], ['sugar', 'sugars_100g', 1], ['saturatedFat', 'saturated-fat_100g', 1],
  ['cholesterol', 'cholesterol_100g', 1000], ['sodium', 'sodium_100g', 1000], ['potassium', 'potassium_100g', 1000],
  ['calcium', 'calcium_100g', 1000], ['iron', 'iron_100g', 1000], ['magnesium', 'magnesium_100g', 1000],
  ['zinc', 'zinc_100g', 1000], ['phosphorus', 'phosphorus_100g', 1000], ['copper', 'copper_100g', 1000],
  ['manganese', 'manganese_100g', 1000], ['selenium', 'selenium_100g', 1_000_000], ['iodine', 'iodine_100g', 1_000_000],
  ['vitaminA', 'vitamin-a_100g', 1_000_000], ['vitaminC', 'vitamin-c_100g', 1000], ['vitaminD', 'vitamin-d_100g', 1_000_000],
  ['vitaminE', 'vitamin-e_100g', 1000], ['vitaminK', 'vitamin-k_100g', 1_000_000], ['thiamin', 'vitamin-b1_100g', 1000],
  ['riboflavin', 'vitamin-b2_100g', 1000], ['niacin', 'vitamin-pp_100g', 1000], ['vitaminB6', 'vitamin-b6_100g', 1000],
  ['folate', 'vitamin-b9_100g', 1_000_000], ['vitaminB12', 'vitamin-b12_100g', 1_000_000],
];

export interface OffProduct {
  code?: string;
  product_name?: string;
  brands?: string;
  serving_quantity?: number | string;
  serving_size?: string;
  nutriments?: Record<string, number | string>;
}

const num = (v: unknown): number | undefined => {
  const n = typeof v === 'string' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : undefined;
};

export function parseOffProduct(p: OffProduct | undefined | null): Food | null {
  if (!p?.code || !p.product_name?.trim()) return null;
  const nm = p.nutriments ?? {};
  const per100g: Nutrients = {};
  const kcal = num(nm['energy-kcal_100g']) ?? (num(nm['energy_100g']) !== undefined ? num(nm['energy_100g'])! / 4.184 : undefined);
  if (kcal !== undefined) per100g.calories = Math.round(kcal * 10) / 10;
  for (const [key, field, mult] of FIELDS) {
    const v = num(nm[field]);
    if (v !== undefined) per100g[key] = Math.round(v * mult * 1000) / 1000;
  }
  if (per100g.calories === undefined && per100g.protein === undefined && per100g.carbs === undefined && per100g.fat === undefined) return null;
  const servings: Serving[] = [{ label: '100 g', grams: 100 }];
  const grams = num(p.serving_quantity);
  if (grams && grams > 0) servings.push({ label: p.serving_size ? `1 serving (${p.serving_size.trim()})` : `1 serving (${Math.round(grams)} g)`, grams });
  const brand = p.brands?.split(',')[0]?.trim();
  return { id: `off:${p.code}`, source: 'off', name: p.product_name.trim(), ...(brand ? { brand } : {}), barcode: p.code, servings, per100g };
}

export function parseOffSearch(body: unknown): Food[] {
  const list = (body as { products?: OffProduct[] } | null)?.products;
  if (!Array.isArray(list)) return [];
  return list.map(parseOffProduct).filter((f): f is Food => f !== null);
}

export function parseOffBarcode(body: unknown): Food | null {
  const b = body as { status?: number; product?: OffProduct } | null;
  if (!b || b.status === 0) return null;
  return parseOffProduct(b.product);
}
