import { NUTRIENT_BY_KEY } from './nutrients';
import { isWeight } from './servings';
import type { Snapshots } from './snapshots';
import type { Food, FoodOrigin, FoodQuality, LogEntry, LoggedServing, Serving } from './types';

/** How usual a USDA portion is; lower is more usual. A medium banana comes before a cup of mashed banana. */
function servingRank(s: Serving, food: Food): number {
  const label = s.label.toLowerCase();
  if (/\b(tbsp|tablespoons?|tsp|teaspoons?|oz|ounces?|lb|pounds?|quart|pint|gallon|inch|nlea|package|container|can|guideline)\b/.test(label)) return 4;
  if (/\bcups?\b/.test(label)) return 3;
  if (s.grams < 10) return 4; // one almond, one grape
  // Eggs are sold and used in recipes as large.
  if (/\blarge\b/.test(label) && !/\b(extra|very)[ -]large\b/.test(label)) return /^eggs?\b/i.test(food.name) ? -1 : 1;
  if (/\bmedium\b/.test(label)) return 0;
  return 2;
}

/** The serving people usually eat: a medium one or a cup for everyday USDA foods, otherwise the package's own serving. 100 g when there is nothing else. */
export function defaultServing(food: Food): Serving {
  const real = food.servings.filter((s) => s.grams !== 100 || !isWeight(s));
  const [first] = trustOf(food) === 'verified' ? [...real].sort((a, b) => servingRank(a, food) - servingRank(b, food)) : real;
  return first ?? food.servings[0] ?? { label: '100 g', grams: 100 };
}

export interface Amount {
  grams: number;
  serving?: LoggedServing;
}

/** The amount the person logged most recently for each food. Skipped when the food has since changed between weight and volume. */
export function lastAmounts(entries: LogEntry[], foods: Record<string, Food>, snapshots: Snapshots): Map<string, Amount> {
  const latest = new Map<string, LogEntry>();
  for (const e of entries) {
    const have = latest.get(e.foodId);
    if (!have || e.loggedAt >= have.loggedAt) latest.set(e.foodId, e);
  }
  const out = new Map<string, Amount>();
  for (const [id, e] of latest) {
    const snap = e.snapshotId ? snapshots[e.snapshotId] : undefined;
    if (snap && snap.basis !== foods[id]?.basis) continue;
    out.set(id, { grams: e.grams, ...(e.serving ? { serving: e.serving } : {}) });
  }
  return out;
}

/** What a plus should log: last time's amount, or one usual serving. */
export function usualAmount(food: Food, last?: Amount): Amount {
  if (last) return last;
  const s = defaultServing(food);
  return isWeight(s) ? { grams: s.grams } : { grams: s.grams, serving: { label: s.label, grams: s.grams, count: 1 } };
}

/** "1 medium (118 g)": the serving name, with its weight added when the name does not already carry one. */
export function servingText(food: Food): string {
  const s = defaultServing(food);
  return /\d\s*(g|ml)\b/i.test(s.label) ? s.label : `${s.label} (${Math.round(s.grams)} ${food.basis ?? 'g'})`;
}

/** Undefined when the food does not list calories. */
export function servingKcal(food: Food): number | undefined {
  const kcal = food.per100g.calories;
  return kcal === undefined ? undefined : Math.round((kcal * defaultServing(food).grams) / 100);
}

const sameCode = (s: string) => s.replace(/\D/g, '').replace(/^0+/, '');

/** A saved food with this barcode, the person's own first, so a product they already entered or used is found again, even offline. */
export function findByBarcode(foods: Record<string, Food>, code: string): Food | undefined {
  const want = sameCode(code);
  if (!want) return undefined;
  const hits = Object.values(foods).filter((f) => !f.archived && f.barcode !== undefined && sameCode(f.barcode) === want);
  return hits.find((f) => f.source === 'custom') ?? hits[0];
}

export interface RankedFoods {
  /** Favorites first, then foods logged lately, then the person's own custom foods. */
  mine: Food[];
  /** Everything else the databases found. */
  other: Food[];
}

const words = (s: string) => s.toLowerCase().split(/\s+/).filter(Boolean);

/**
 * Puts the foods a person already uses ahead of database results. Their own foods are matched on this device,
 * so they show up even when the food database cannot be reached.
 */
export function rankFoods(query: string, known: Record<string, Food>, favorites: string[], entries: LogEntry[], found: Food[]): RankedFoods {
  const q = words(query);
  const matches = (f: Food) => {
    const hay = `${f.name} ${f.brand ?? ''}`.toLowerCase();
    return q.every((w) => hay.includes(w));
  };
  const out: Food[] = [];
  const seen = new Set<string>();
  const take = (f: Food | undefined) => {
    if (!f || f.archived || seen.has(f.id) || !matches(f)) return;
    seen.add(f.id);
    out.push(f);
  };
  for (const id of favorites) take(known[id]);
  for (const e of [...entries].sort((a, b) => b.loggedAt - a.loggedAt)) take(known[e.foodId]);
  for (const f of Object.values(known)) if (f.source === 'custom') take(f);
  return { mine: out, other: found.filter((f) => !seen.has(f.id)) };
}

export type Trust = FoodQuality | 'yours';

/** How much to trust a food's numbers. Foods saved before the server set a quality are worked out from their source. */
export function trustOf(food: Food): Trust {
  if (food.source === 'custom') return 'yours';
  if (food.quality) return food.quality;
  if (food.source === 'off') return 'community';
  return food.brand || food.barcode ? 'label' : 'verified';
}

export const TRUST_LABEL: Record<Trust, string> = { verified: 'USDA reference', label: 'Label', community: 'Community', yours: 'Yours' };

export const TRUST_HELP: Record<Trust, string> = {
  verified: 'USDA reference: measured, calculated or averaged by the USDA for everyday foods.',
  label: 'Label: copied from the manufacturer\u2019s nutrition label (USDA branded foods).',
  community: 'Community: entered by volunteers on Open Food Facts, so check it against the package.',
  yours: 'Yours: you entered these numbers.',
};

const DATASET: Record<FoodOrigin['dataset'], string> = {
  foundation: 'USDA Foundation Foods',
  sr_legacy: 'USDA SR Legacy',
  survey: 'USDA survey foods (FNDDS)',
  branded: 'USDA Branded Foods',
};

/** "USDA SR Legacy, April 2018. 17 of 30 values measured in a lab, 6 estimated, 7 with no method stated." */
export function originText(o: FoodOrigin): string {
  const [y, m] = (o.release ?? '').split('-').map(Number);
  const when = y && m ? `, ${new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}` : '';
  const known = (o.measured ?? 0) + (o.estimated ?? 0);
  const how = known > 0 ? ` ${o.measured ?? 0} of ${known + (o.unstated ?? 0)} values measured in a lab, ${o.estimated ?? 0} estimated${o.unstated ? `, ${o.unstated} with no method stated` : ''}.` : o.dataset === 'branded' ? '' : ' How each value was obtained is not stated.';
  return `${DATASET[o.dataset]}${when}.${how}`;
}

/** A saved food brought up to date with a newer copy. Sizes the person already had are kept. Logged days keep their own numbers. */
export function mergeFresh(saved: Food, fresh: Food): Food {
  const have = new Set(saved.servings.map((s) => s.label));
  // Sizes in grams mean nothing for a food now measured in millilitres, or the other way round.
  const servings = saved.basis === fresh.basis ? [...saved.servings, ...fresh.servings.filter((s) => !have.has(s.label))] : fresh.servings;
  const next: Food = { ...saved, ...fresh, servings, ...(saved.portionsChecked ? { portionsChecked: true } : {}) };
  // These describe the numbers, so they go when the numbers are replaced.
  for (const k of ['basis', 'filledFrom', 'origin'] as const) if (fresh[k] === undefined) delete next[k];
  return next;
}

const FILLED_FROM: Record<FoodQuality, string> = { verified: 'USDA reference data', label: 'the USDA label record', community: 'Open Food Facts' };

/** "Fiber and Iron come from Open Food Facts.", for a record whose gaps were filled from another one. */
export function filledText(food: Food): string | null {
  if (!food.filledFrom?.length) return null;
  return food.filledFrom.map(({ quality, nutrients }) => {
    const names = nutrients.map((k) => NUTRIENT_BY_KEY[k]?.label ?? k);
    const list = names.length > 4 ? `${names.length} values` : names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];
    return `${list} ${names.length > 1 ? 'come' : 'comes'} from ${FILLED_FROM[quality]}.`;
  }).join(' ');
}
