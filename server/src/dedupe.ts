import type { Food, FoodQuality, Nutrients, NutrientKey } from './types.js';
import { singular, tokens as words } from './words.js';

const tokens = (s: string) => words(s).map(singular);
const stripZeros = (s: string) => s.replace(/^0+/, '');
const TRUST: Record<FoodQuality, number> = { verified: 0, label: 1, community: 2 };

/** How many nutrients a record reports. The fuller record is the better one to keep. */
export const completeness = (f: Food): number => Object.keys(f.per100g).length;

/** Two records for one food should agree on energy; when they do not, one of them is wrong and we do not mix them. */
function sameEnergy(a: Nutrients, b: Nutrients): boolean {
  if (a.calories === undefined || b.calories === undefined) return true;
  return Math.abs(a.calories - b.calories) <= Math.max(15, 0.15 * Math.max(a.calories, b.calories));
}

/** Same barcode, or the same name and brand, with matching energy. */
function sameFood(a: Food, b: Food): boolean {
  if (a.id === b.id) return true;
  // One barcode is one product, even when two databases disagree about it (we then keep one record and do not mix them).
  if (a.barcode && b.barcode && stripZeros(a.barcode) === stripZeros(b.barcode)) return true;
  if (a.basis !== b.basis || !sameEnergy(a.per100g, b.per100g)) return false;
  if (a.barcode && b.barcode) return false;
  if (a.barcode || b.barcode) return false;
  const key = (f: Food) => `${tokens(f.name).sort().join(' ')}|${tokens(f.brand ?? '').sort().join(' ')}`;
  return key(a) === key(b);
}

/** Keeps the fuller record (then the more trusted one) and fills its gaps from the others: nutrients, serving sizes, brand and barcode. */
function mergeGroup(group: Food[]): Food {
  const best = [...group].sort((a, b) => completeness(b) - completeness(a) || TRUST[a.quality ?? 'verified'] - TRUST[b.quality ?? 'verified'])[0]!;
  if (group.length === 1) return best;
  const per100g: Nutrients = { ...best.per100g };
  const servings = [...best.servings];
  let brand = best.brand;
  let barcode = best.barcode;
  let packageSize = best.packageSize;
  const filledFrom = [...(best.filledFrom ?? [])];
  // The local catalog knows how values were obtained; the live copy of the same food does not.
  const origin = group.find((f) => f.id === best.id && f.origin?.measured !== undefined)?.origin ?? best.origin;
  for (const other of group) {
    if (other === best) continue;
    // Per 100 g and per 100 ml are different things, so neither numbers nor sizes are shared between them.
    const sameBasis = best.basis === other.basis;
    if (sameBasis && sameEnergy(best.per100g, other.per100g)) {
      const nutrients = (Object.keys(other.per100g) as NutrientKey[]).filter((k) => per100g[k] === undefined);
      for (const k of nutrients) per100g[k] = other.per100g[k]!;
      if (nutrients.length > 0 && other.quality && other.quality !== best.quality) filledFrom.push({ quality: other.quality, nutrients });
    }
    if (sameBasis) for (const s of other.servings) {
      if (!servings.some((x) => x.label === s.label || Math.abs(x.grams - s.grams) < 0.5)) servings.push(s);
    }
    brand ??= other.brand;
    barcode ??= other.barcode;
    packageSize ??= other.packageSize;
  }
  return { ...best, per100g, servings, ...(brand ? { brand } : {}), ...(barcode ? { barcode } : {}), ...(packageSize ? { packageSize } : {}), ...(origin ? { origin } : {}), ...(filledFrom.length > 0 ? { filledFrom } : {}) };
}

/** Collapses repeats of one food (found in more than one database, or twice in one) into a single, fuller record. Order follows first appearance. */
export function mergeDuplicates(foods: Food[]): Food[] {
  const groups: Food[][] = [];
  for (const f of foods) {
    const g = groups.find((members) => members.some((m) => sameFood(m, f)));
    if (g) g.push(f);
    else groups.push([f]);
  }
  return groups.map(mergeGroup);
}
