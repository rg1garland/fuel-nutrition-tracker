import type { Food, FoodQuality } from './types.js';
import { distance, searchWords, singular as stem, tokens } from './words.js';

const stripZeros = (s: string) => s.replace(/^0+/, '');

const isBarcode = (q: string) => /^\d{8,14}$/.test(q.trim());

/** 0 = every search word is a whole word in the name (plurals count), 1 = every word appears in the name or brand, 2 = anything else. */
function relevance(food: Food, query: string[]): number {
  const name = new Set(tokens(food.name).map(stem));
  if (query.every((w) => name.has(stem(w)))) return 0;
  const hay = `${food.name} ${food.brand ?? ''}`.toLowerCase();
  return query.every((w) => hay.includes(w)) ? 1 : 2;
}

/** Calories or two macros missing means the record is too thin to log reliably. */
function incomplete(food: Food): boolean {
  const n = food.per100g;
  if (n.calories === undefined) return true;
  return [n.protein, n.carbs, n.fat].filter((v) => v === undefined).length >= 2;
}

const GENERIC_TRUST: Record<FoodQuality, number> = { verified: 0, label: 1, community: 2 };
const BRAND_TRUST: Record<FoodQuality, number> = { label: 1, community: 2, verified: 3 };

/**
 * Orders search results so the best match comes first.
 *  - A barcode typed into search puts the product with that barcode first.
 *  - Foods whose name contains every search word beat looser matches.
 *  - Thin records (no calories, or two macros missing) sink below complete ones.
 *  - A plain food word ("banana", "rice") prefers Verified reference data over Label over Community.
 *  - A query that names a brand ("kind bar") puts that brand's products first, then Verified foods.
 *  - Within a tier the plainest food comes first ("Bananas, raw" before "Banana bread pudding"), then the order the databases returned.
 */
export function rankSearch(query: string, foods: Food[]): Food[] {
  const q = searchWords(query);
  if (q.length === 0) return foods;
  const code = isBarcode(query) ? stripZeros(query.trim()) : null;
  const broadOatQuery = q.length === 1 && stem(q[0]) === 'oat';
  // A search word is a brand word when a product's brand has it and no reference food's name does ("quaker", but not "oats").
  const verifiedWords = new Set(foods.filter((f) => f.quality === 'verified').flatMap((f) => tokens(f.name).map(stem)));
  const brandWords = new Set(foods.flatMap((f) => tokens(f.brand ?? '')).filter((w) => q.includes(w) && !verifiedWords.has(stem(w))));
  const brandHit = (f: Food) => tokens(f.brand ?? '').some((b) => brandWords.has(b));
  const brandQuery = brandWords.size > 0;
  const isOatForm = (food: Food) => {
    const name = food.name.toLowerCase();
    const nameWords = new Set(tokens(name).map(stem));
    if (/\b(?:bread|biscuit|cookie|coffee|latte|milk|cereal|bar|cake|muffin|pancake|waffle|granola|snack|smoothie|drink|beverage)\b/.test(name)) return false;
    return (
      nameWords.has('rolled') ||
      (nameWords.has('steel') && nameWords.has('cut')) ||
      ['groat', 'bran', 'instant', 'quick', 'oatmeal', 'irish', 'scottish', 'pinhead'].some((w) => nameWords.has(w)) ||
      (nameWords.has('old') && nameWords.has('fashioned')) ||
      (nameWords.has('whole') && nameWords.has('oat')) ||
      /^oats(?:\b|,)/.test(name)
    );
  };
  const scored = foods.map((f, i) => {
    const exact = code !== null && f.barcode !== undefined && stripZeros(f.barcode) === code ? 0 : 1;
    const q2 = f.quality ?? 'verified';
    const trust = brandQuery ? (brandHit(f) ? 0 : BRAND_TRUST[q2]) : GENERIC_TRUST[q2];
    const oatForm = broadOatQuery ? (isOatForm(f) ? 0 : 1) : 0;
    const match = relevance(f, q);
    return { f, key: [exact, oatForm, match, incomplete(f) ? 1 : 0, trust, match < 2 ? distance(f.name, q) : 0, i] };
  });
  scored.sort((a, b) => {
    for (let k = 0; k < a.key.length; k++) if (a.key[k] !== b.key[k]) return a.key[k]! - b.key[k]!;
    return 0;
  });
  return scored.map((s) => s.f);
}
