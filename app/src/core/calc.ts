import { NUTRIENTS, type NutrientKey, type Nutrients } from './nutrients';
import type { Snapshots } from './snapshots';
import { MEAL_SLOTS, type Food, type LogEntry, type MealSlot } from './types';

/** Nutrients in a given weight of a food. Keys the food does not report stay missing. */
export function nutrientsForGrams(food: Pick<Food, 'per100g'>, grams: number): Nutrients {
  const out: Nutrients = {};
  const factor = Math.max(0, grams) / 100;
  for (const n of NUTRIENTS) {
    const v = food.per100g[n.key];
    if (typeof v === 'number' && Number.isFinite(v)) out[n.key] = v * factor;
  }
  return out;
}

export function addNutrients(a: Nutrients, b: Nutrients): Nutrients {
  const out: Nutrients = { ...a };
  for (const n of NUTRIENTS) {
    const v = b[n.key];
    if (typeof v === 'number') out[n.key] = (out[n.key] ?? 0) + v;
  }
  return out;
}

export function sumNutrients(list: Nutrients[]): Nutrients {
  return list.reduce(addNutrients, {} as Nutrients);
}

export interface ResolvedEntry {
  entry: LogEntry;
  food: Food;
  nutrients: Nutrients;
}

/** The food as it was when the entry was logged. Later changes to the food do not reach it. */
export function loggedFood(entry: LogEntry, foods: Record<string, Food>, snapshots: Snapshots): Food | undefined {
  const food = foods[entry.foodId];
  const snap = entry.snapshotId ? snapshots[entry.snapshotId] : undefined;
  if (!snap) return food;
  const source = entry.foodId.startsWith('usda:') ? 'usda' : entry.foodId.startsWith('off:') ? 'off' : 'custom';
  return { ...(food ?? { id: entry.foodId, source, servings: [{ label: '100 g', grams: 100 }] }), basis: undefined, ...snap };
}

/** Joins log entries to the food as logged; entries with neither a snapshot nor a food are skipped. */
export function resolveEntries(entries: LogEntry[], foods: Record<string, Food>, snapshots: Snapshots = {}): ResolvedEntry[] {
  const out: ResolvedEntry[] = [];
  for (const entry of entries) {
    const food = loggedFood(entry, foods, snapshots);
    if (!food) continue;
    out.push({ entry, food, nutrients: nutrientsForGrams(food, entry.grams) });
  }
  return out;
}

export function entriesForDate(entries: LogEntry[], date: string): LogEntry[] {
  return entries.filter((e) => e.date === date);
}

export function dayTotals(resolved: ResolvedEntry[]): Nutrients {
  return sumNutrients(resolved.map((r) => r.nutrients));
}

export interface Coverage {
  /** Foods that list the nutrient, out of all foods. */
  listed: number;
  total: number;
  /** Share of the calories that come from foods that list it, 0 to 1. */
  share: number;
}

/** How much of what was eaten a nutrient's total is based on. A food that does not list iron is unknown, not iron-free. */
export function nutrientCoverage(resolved: ResolvedEntry[], key: NutrientKey): Coverage {
  const has = resolved.filter((r) => r.nutrients[key] !== undefined);
  const kcal = (list: ResolvedEntry[]) => list.reduce((a, r) => a + (r.nutrients.calories ?? 0), 0);
  const all = kcal(resolved);
  return { listed: has.length, total: resolved.length, share: all > 0 ? kcal(has) / all : resolved.length > 0 ? has.length / resolved.length : 0 };
}

export function groupBySlot(resolved: ResolvedEntry[]): Record<MealSlot, ResolvedEntry[]> {
  const groups = Object.fromEntries(MEAL_SLOTS.map((s) => [s, [] as ResolvedEntry[]])) as Record<MealSlot, ResolvedEntry[]>;
  for (const r of resolved) groups[r.entry.slot].push(r);
  for (const s of MEAL_SLOTS) groups[s].sort((a, b) => a.entry.loggedAt - b.entry.loggedAt);
  return groups;
}

/** Share of a daily target, as a whole-number percent. Null when the target is unknown. */
export function percentOf(amount: number | undefined, target: number | undefined): number | null {
  if (typeof amount !== 'number' || !target || target <= 0) return null;
  return Math.round((amount / target) * 100);
}

/** Calories contributed by each macro (4/4/9 kcal per gram) as fractions of their sum. */
export function macroSplit(totals: Nutrients): { protein: number; carbs: number; fat: number } | null {
  const p = (totals.protein ?? 0) * 4;
  const c = (totals.carbs ?? 0) * 4;
  const f = (totals.fat ?? 0) * 9;
  const sum = p + c + f;
  if (sum <= 0) return null;
  return { protein: p / sum, carbs: c / sum, fat: f / sum };
}

/** Local calendar day as YYYY-MM-DD. */
export function dateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addDays(key: string, days: number): string {
  const [y, m, d] = key.split('-').map(Number);
  return dateKey(new Date(y, m - 1, d + days));
}
