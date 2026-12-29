import { atwaterKcal } from './validate.js';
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
  serving_quantity_unit?: string;
  serving_size?: string;
  quantity?: string;
  product_quantity?: number | string;
  product_quantity_unit?: string;
  nutriments?: Record<string, number | string>;
}

const num = (v: unknown): number | undefined => {
  const n = typeof v === 'string' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : undefined;
};

function packageSize(p: OffProduct): { amount: number; unit: string } | undefined {
  const normalize = (amount: number, rawUnit: string) => {
    if (!Number.isFinite(amount) || amount <= 0) return undefined;
    const unit = rawUnit.toLowerCase();
    if (unit === 'mg') return { amount: amount / 1000, unit: 'g' };
    if (unit === 'cl') return { amount: amount / 100, unit: 'l' };
    const aliases: Record<string, string> = { gr: 'g', gram: 'g', grams: 'g', liter: 'l', litre: 'l', liters: 'l', litres: 'l', lbs: 'lb' };
    const canonical = aliases[unit] ?? unit;
    return ['g', 'kg', 'ml', 'l', 'oz', 'lb'].includes(canonical) ? { amount, unit: canonical } : undefined;
  };
  const text = p.quantity?.trim();
  if (text) {
    const multi = /^(\d+(?:[.,]\d+)?)\s*[x×]\s*(\d+(?:[.,]\d+)?)\s*(kg|g|mg|ml|cl|l|oz|lb|lbs)\s*$/i.exec(text);
    if (multi) {
      const parsed = normalize(Number(multi[2].replace(',', '.')), multi[3]);
      const count = Number(multi[1].replace(',', '.'));
      if (parsed && count > 0) return { ...parsed, amount: parsed.amount * count };
    }
    const single = /^(\d+(?:[.,]\d+)?)\s*(kg|g|mg|ml|cl|l|oz|lb|lbs)\s*$/i.exec(text);
    if (single) {
      const parsed = normalize(Number(single[1].replace(',', '.')), single[2]);
      if (parsed) return parsed;
    }
  }
  const amount = num(p.product_quantity);
  return amount !== undefined && p.product_quantity_unit ? normalize(amount, p.product_quantity_unit) : undefined;
}

/**
 * Whether a product is measured by volume. Its "per 100 g" fields are then per 100 ml. The serving decides;
 * the package size is only asked when there is no serving, because some foods are sold by volume but served by weight.
 */
function byVolume(p: OffProduct, size: { unit: string } | undefined): boolean {
  const unit = p.serving_quantity_unit?.trim().toLowerCase();
  if (unit) return unit === 'ml' || unit === 'l' || unit === 'cl';
  const text = p.serving_size ?? '';
  if (/\d\s*(g|gr|grams?|kg|mg)\b/i.test(text)) return false;
  if (/\d\s*(ml|cl|dl|l|fl\.?\s*oz)\b/i.test(text)) return true;
  return !text && (size?.unit === 'ml' || size?.unit === 'l');
}

export function parseOffProduct(p: OffProduct | undefined | null): Food | null {
  if (!p?.code || !p.product_name?.trim()) return null;
  const nm = p.nutriments ?? {};
  const per100g: Nutrients = {};
  const kcalField = num(nm['energy-kcal_100g']);
  const kj = num(nm['energy_100g']);
  const kcalFromKj = kj !== undefined ? kj / 4.184 : undefined;
  const kcal = kcalField ?? kcalFromKj;
  if (kcal !== undefined) per100g.calories = Math.round(kcal * 10) / 10;
  for (const [key, field, mult] of FIELDS) {
    const v = num(nm[field]);
    if (v !== undefined) per100g[key] = Math.round(v * mult * 1000) / 1000;
  }
  // When the kcal and kJ fields disagree (a common entry mistake), keep whichever matches the macros.
  if (kcalField !== undefined && kcalFromKj !== undefined && Math.abs(kcalField - kcalFromKj) > 0.25 * Math.max(kcalField, kcalFromKj)) {
    const est = atwaterKcal(per100g);
    if (est !== undefined) per100g.calories = Math.round((Math.abs(kcalField - est) <= Math.abs(kcalFromKj - est) ? kcalField : kcalFromKj) * 10) / 10;
  }
  if (per100g.calories === undefined && per100g.protein === undefined && per100g.carbs === undefined && per100g.fat === undefined) return null;
  const size = packageSize(p);
  const basis = byVolume(p, size) ? 'ml' : 'g';
  const servings: Serving[] = [{ label: `100 ${basis}`, grams: 100 }];
  const grams = num(p.serving_quantity);
  if (grams && grams > 0) servings.push({ label: p.serving_size ? `1 serving (${p.serving_size.trim()})` : `1 serving (${Math.round(grams)} ${basis})`, grams });
  const brand = p.brands?.split(',')[0]?.trim();
  return { id: `off:${p.code}`, source: 'off', quality: 'community', name: p.product_name.trim(), ...(brand ? { brand } : {}), barcode: p.code, servings, per100g, ...(basis === 'ml' ? { basis } : {}), ...(size ? { packageSize: size } : {}) };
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
