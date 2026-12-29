import type { Profile } from './dailyValues';
import type { NutrientKey } from './nutrients';
import { freezeEntries, pruneSnapshots, type Snapshots } from './snapshots';
import type { Food, LogEntry, Meal, Targets } from './types';
import { isValidRace, type Race } from './races';
import { isValidCheckIn, type CheckIn } from './recovery';
import { isValidSession, type PlannedSession } from './trainingPlan';
import type { Workout } from './workouts';

/** Account-synced app data; grocery lists and cart selections deliberately remain on-device only. */
export interface SyncData {
  foods: Record<string, Food>;
  foodSnapshots: Snapshots;
  entries: LogEntry[];
  meals: Meal[];
  favorites: string[];
  targets: Targets;
  profile: Profile | null;
  priorityNutrients: NutrientKey[];
  workouts: Workout[];
  trainingPlan: PlannedSession[];
  races: Race[];
  checkIns: CheckIn[];
}

export const EMPTY_SYNC: SyncData = { foods: {}, foodSnapshots: {}, entries: [], meals: [], favorites: [], targets: { calories: 2000, protein: 100, carbs: 250, fat: 67 }, profile: null, priorityNutrients: [], workouts: [], trainingPlan: [], races: [], checkIns: [] };

export function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a as object);
  const kb = Object.keys(b as object);
  if (ka.length !== kb.length) return false;
  return ka.every((k) => deepEqual((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

/**
 * Three-way merge of one value. `base` is what both sides last agreed on.
 * - Only one side changed it: take that side (a deletion counts as a change).
 * - Both changed it the same way: fine.
 * - One side deleted it while the other edited it: keep the edit, so nothing is lost silently.
 * - Both edited it differently: this device's version wins.
 */
export function merge3<T>(local: T | undefined, remote: T | undefined, base: T | undefined): T | undefined {
  if (deepEqual(local, remote)) return local;
  if (deepEqual(local, base)) return remote;
  if (deepEqual(remote, base)) return local;
  if (local === undefined) return remote;
  if (remote === undefined) return local;
  return local;
}

function mergeById<T extends { id: string }>(local: T[], remote: T[], base: T[]): T[] {
  const byId = (list: T[]) => new Map(list.map((x) => [x.id, x]));
  const [l, r, b] = [byId(local), byId(remote), byId(base)];
  const out: T[] = [];
  const seen = new Set<string>();
  // Local order first, then anything that only the other device has.
  for (const id of [...l.keys(), ...r.keys()]) {
    if (seen.has(id)) continue;
    seen.add(id);
    const v = merge3(l.get(id), r.get(id), b.get(id));
    if (v !== undefined) out.push(v);
  }
  return out;
}

function mergeSet(local: string[], remote: string[], base: string[]): string[] {
  const out: string[] = [];
  for (const id of new Set([...local, ...remote])) {
    const v = merge3(local.includes(id) ? id : undefined, remote.includes(id) ? id : undefined, base.includes(id) ? id : undefined);
    if (v !== undefined) out.push(id);
  }
  return out;
}

function mergeRecord<T>(local: Record<string, T>, remote: Record<string, T>, base: Record<string, T>): Record<string, T> {
  const out: Record<string, T> = {};
  for (const id of new Set([...Object.keys(local), ...Object.keys(remote)])) {
    const v = merge3(local[id], remote[id], base[id]);
    if (v !== undefined) out[id] = v;
  }
  return out;
}

export function mergeSync(local: SyncData, remote: SyncData, base: SyncData): SyncData {
  const entries = mergeById(local.entries, remote.entries, base.entries);
  return {
    foods: mergeRecord(local.foods, remote.foods, base.foods),
    // Snapshots never change, so both sides are simply added together and the unused ones dropped.
    foodSnapshots: pruneSnapshots(entries, { ...remote.foodSnapshots, ...local.foodSnapshots }),
    entries,
    meals: mergeById(local.meals, remote.meals, base.meals),
    favorites: mergeSet(local.favorites, remote.favorites, base.favorites),
    targets: merge3(local.targets, remote.targets, base.targets) as Targets,
    profile: merge3(local.profile, remote.profile, base.profile) ?? null,
    priorityNutrients: merge3(local.priorityNutrients, remote.priorityNutrients, base.priorityNutrients) as NutrientKey[],
    workouts: mergeById(local.workouts, remote.workouts, base.workouts),
    trainingPlan: mergeById(local.trainingPlan, remote.trainingPlan, base.trainingPlan),
    races: mergeById(local.races, remote.races, base.races),
    checkIns: mergeById(local.checkIns, remote.checkIns, base.checkIns),
  };
}

/** Accepts whatever the server sends back and fills anything missing, so an old or partial snapshot cannot crash the app. */
export function normalizeSync(raw: unknown): SyncData {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<SyncData>;
  const foods = r.foods && typeof r.foods === 'object' ? r.foods : {};
  const saved = r.foodSnapshots && typeof r.foodSnapshots === 'object' ? r.foodSnapshots : {};
  return {
    foods,
    // A copy made before snapshots existed is brought up to date here, the same way the device's own data is.
    ...freezeEntries(Array.isArray(r.entries) ? r.entries : [], foods, saved),
    meals: Array.isArray(r.meals) ? r.meals : [],
    favorites: Array.isArray(r.favorites) ? r.favorites : [],
    targets: r.targets && typeof r.targets === 'object' ? { ...EMPTY_SYNC.targets, ...r.targets } : EMPTY_SYNC.targets,
    profile: r.profile && typeof r.profile === 'object' ? r.profile : null,
    priorityNutrients: Array.isArray(r.priorityNutrients) ? r.priorityNutrients : [],
    workouts: Array.isArray(r.workouts) ? r.workouts : [],
    trainingPlan: Array.isArray(r.trainingPlan) ? r.trainingPlan.filter(isValidSession) : [],
    races: Array.isArray(r.races) ? r.races.filter(isValidRace) : [],
    checkIns: Array.isArray(r.checkIns) ? r.checkIns.filter(isValidCheckIn) : [],
  };
}
