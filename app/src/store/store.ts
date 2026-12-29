import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import { dateKey } from '../core/calc';
import { isValidProfile, targetsFromProfile, type Profile } from '../core/dailyValues';
import { MICRO_KEYS, type NutrientKey } from '../core/nutrients';
import { MAX_PRIORITY } from '../core/plans';
import { isValidRace, MAX_RACES, type Race } from '../core/races';
import { isValidCheckIn, type CheckIn } from '../core/recovery';
import { isValidSession, MAX_SESSIONS, type PlannedSession } from '../core/trainingPlan';
import { freezeEntries, snapshotId, snapshotOf, type Snapshots } from '../core/snapshots';
import type { Workout } from '../core/workouts';
import { moveWorkout as shiftWorkout } from '../core/weekBoard';
import { addGroceryItem as mergeGroceryItem, addMealIngredients, createGroceryItem, type GroceryItem } from '../core/grocery';
import { DEFAULT_TARGETS, type Food, type FoodSnapshot, type LoggedServing, type LogEntry, type Meal, type MealItem, type MealSlot, type Quantity, type Targets } from '../core/types';
import { newId } from '../lib/ids';

export { DEFAULT_TARGETS };

export const DATA_KEY = 'fuel-data-v1';
/** 2: entries carry the numbers they were logged with (`foodSnapshots`) and may carry the size that was picked. */
export const DATA_VERSION = 2;

export interface AppState {
  foods: Record<string, Food>;
  /** What each entry counts, by content id. Shared between entries and never edited. */
  foodSnapshots: Snapshots;
  entries: LogEntry[];
  meals: Meal[];
  groceryItems: GroceryItem[];
  favorites: string[];
  targets: Targets;
  profile: Profile | null;
  priorityNutrients: NutrientKey[];
  workouts: Workout[];
  trainingPlan: PlannedSession[];
  races: Race[];
  checkIns: CheckIn[];

  /** Saves or replaces a food so entries can refer to it later. */
  upsertFood: (food: Food) => void;
  logFood: (input: { foodId: string; grams: number; slot: MealSlot; date?: string; mealName?: string; serving?: LoggedServing }) => LogEntry | null;
  /** New grams replace the picked size too, unless a size comes with them. */
  updateEntry: (id: string, patch: Partial<Pick<LogEntry, 'grams' | 'slot' | 'serving'>>) => void;
  /** Makes an entry count the food's current numbers instead of the ones it was logged with. */
  refreshEntry: (id: string) => void;
  removeEntry: (id: string) => void;
  removeEntries: (ids: string[]) => void;
  /** Puts a removed entry back where it was. Its snapshot comes along, since a sync may have dropped it meanwhile. */
  restoreEntry: (entry: LogEntry, index: number, snapshot?: FoodSnapshot) => void;
  /** Logs one meal of a day again on another day, with the foods' current numbers. Returns the new entries. */
  copyMeal: (from: string, to: string, slot: MealSlot) => LogEntry[];
  toggleFavorite: (foodId: string) => void;
  /** Hides a food from lists (and favorites), or brings it back. Logged days and saved meals keep it. */
  setArchived: (foodId: string, archived: boolean) => void;
  saveMeal: (name: string, items: MealItem[]) => Meal | null;
  deleteMeal: (id: string) => void;
  updateMeal: (id: string, name: string, items: MealItem[]) => boolean;
  restoreMeal: (meal: Meal, index: number) => void;
  logMeal: (mealId: string, slot: MealSlot, date?: string) => number;
  addGroceryItem: (name: string, amount: number, unit: string) => boolean;
  addMealToGrocery: (mealId: string) => number;
  updateGroceryAmount: (id: string, amount: number, unit: string) => void;
  toggleGroceryItem: (id: string) => void;
  removeGroceryItem: (id: string) => void;
  setGroceryProduct: (id: string, product: Food) => void;
  setGroceryPackageSize: (id: string, packageSize: Quantity | null) => void;
  clearCheckedGroceryItems: () => void;
  setTargets: (t: Targets) => void;
  setProfile: (p: Profile | null) => void;
  /** Replaces the calorie and macro targets with ones worked out from the saved profile. Returns false without a valid profile. */
  applyProfileTargets: () => boolean;
  setPriorityNutrients: (keys: NutrientKey[]) => void;
  /** Adds imported workouts, skipping ones already present. Returns how many were new. */
  addWorkouts: (list: Workout[]) => number;
  removeWorkout: (id: string) => void;
  /** Moves a logged workout to another day. */
  moveWorkout: (id: string, date: string) => void;
  addSession: (s: Omit<PlannedSession, 'id'>) => PlannedSession | null;
  removeSession: (id: string) => void;
  addRace: (r: Omit<Race, 'id'>) => Race | null;
  removeRace: (id: string) => void;
  /** One per day: saving again for the same date replaces it. */
  setCheckIn: (date: string, feeling: number) => void;
  resetAll: () => void;
}

const INITIAL = {
  foods: {} as Record<string, Food>,
  foodSnapshots: {} as Snapshots,
  entries: [] as LogEntry[],
  meals: [] as Meal[],
  groceryItems: [] as GroceryItem[],
  favorites: [] as string[],
  targets: DEFAULT_TARGETS,
  profile: null as Profile | null,
  priorityNutrients: [] as NutrientKey[],
  workouts: [] as Workout[],
  trainingPlan: [] as PlannedSession[],
  races: [] as Race[],
  checkIns: [] as CheckIn[],
};

/** Brings data saved by an earlier version up to date. Only adds; nothing is removed. */
export function migrate(state: unknown, version: number): Partial<AppState> {
  const s = (state && typeof state === 'object' ? state : {}) as Partial<AppState>;
  if (version >= 2) return s;
  return { ...s, ...freezeEntries(s.entries ?? [], s.foods ?? {}, s.foodSnapshots) };
}

/** `onOpened` is told when saved data has been read, with the error if it could not be. */
export function createAppStore(storage: StateStorage, now: () => number = Date.now, onOpened?: (error?: unknown) => void) {
  return create<AppState>()(
    persist(
      (set, get) => ({
        ...INITIAL,

        upsertFood: (food) => set((s) => ({ foods: { ...s.foods, [food.id]: food } })),

        logFood: ({ foodId, grams, slot, date, mealName, serving }) => {
          const food = get().foods[foodId];
          if (!food || !(grams > 0)) return null;
          const snap = snapshotOf(food);
          const snapId = snapshotId(snap);
          const entry: LogEntry = {
            id: newId(),
            date: date ?? dateKey(new Date(now())),
            slot,
            foodId,
            grams,
            ...(serving ? { serving } : {}),
            snapshotId: snapId,
            loggedAt: now(),
            ...(mealName ? { mealName } : {}),
          };
          set((s) => ({ entries: [...s.entries, entry], ...(s.foodSnapshots[snapId] ? {} : { foodSnapshots: { ...s.foodSnapshots, [snapId]: snap } }) }));
          return entry;
        },

        updateEntry: (id, patch) =>
          set((s) => ({
            entries: s.entries.map((e) => {
              if (e.id !== id) return e;
              const next = { ...e, ...(patch.slot ? { slot: patch.slot } : {}) };
              if (patch.grams && patch.grams > 0) {
                next.grams = patch.grams;
                delete next.serving;
                if (patch.serving) next.serving = patch.serving;
              }
              return next;
            }),
          })),

        refreshEntry: (id) =>
          set((s) => {
            const food = s.foods[s.entries.find((e) => e.id === id)?.foodId ?? ''];
            if (!food) return {};
            const snap = snapshotOf(food);
            const snapId = snapshotId(snap);
            return { foodSnapshots: { ...s.foodSnapshots, [snapId]: snap }, entries: s.entries.map((e) => (e.id === id ? { ...e, snapshotId: snapId } : e)) };
          }),

        removeEntry: (id) => set((s) => ({ entries: s.entries.filter((e) => e.id !== id) })),

        removeEntries: (ids) => set((s) => ({ entries: s.entries.filter((e) => !ids.includes(e.id)) })),

        restoreEntry: (entry, index, snapshot) =>
          set((s) => {
            if (s.entries.some((e) => e.id === entry.id)) return {};
            return {
              entries: [...s.entries.slice(0, index), entry, ...s.entries.slice(index)],
              ...(entry.snapshotId && snapshot ? { foodSnapshots: { ...s.foodSnapshots, [entry.snapshotId]: snapshot } } : {}),
            };
          }),

        copyMeal: (from, to, slot) => {
          const { entries, foods } = get();
          const foodSnapshots = { ...get().foodSnapshots };
          const copies = entries.filter((e) => e.date === from && e.slot === slot && (foods[e.foodId] || (e.snapshotId && foodSnapshots[e.snapshotId]))).map((e) => {
            const next: LogEntry = { ...e, id: newId(), date: to, loggedAt: now() };
            const food = foods[e.foodId];
            const old = e.snapshotId ? foodSnapshots[e.snapshotId] : undefined;
            // An amount in grams is not the same amount in millilitres, so such an entry keeps its old numbers.
            if (food && (!old || old.basis === food.basis)) {
              const snap = snapshotOf(food);
              next.snapshotId = snapshotId(snap);
              foodSnapshots[next.snapshotId] ??= snap;
            }
            return next;
          });
          if (copies.length) set({ entries: [...entries, ...copies], foodSnapshots });
          return copies;
        },

        toggleFavorite: (foodId) =>
          set((s) => ({ favorites: s.favorites.includes(foodId) ? s.favorites.filter((f) => f !== foodId) : [...s.favorites, foodId] })),

        setArchived: (foodId, archived) =>
          set((s) => {
            const food = s.foods[foodId];
            if (!food) return {};
            const next = { ...food };
            delete next.archived;
            if (archived) next.archived = true;
            return { foods: { ...s.foods, [foodId]: next }, ...(archived ? { favorites: s.favorites.filter((f) => f !== foodId) } : {}) };
          }),

        saveMeal: (name, items) => {
          const clean = items.filter((i) => get().foods[i.foodId] && i.grams > 0);
          const trimmed = name.trim();
          if (!trimmed || clean.length === 0) return null;
          const meal: Meal = { id: newId(), name: trimmed, items: clean, createdAt: now() };
          set((s) => ({ meals: [...s.meals, meal] }));
          return meal;
        },

        deleteMeal: (id) => set((s) => ({ meals: s.meals.filter((m) => m.id !== id) })),

        updateMeal: (id, name, items) => {
          const clean = items.filter((i) => get().foods[i.foodId] && i.grams > 0);
          const trimmed = name.trim();
          if (!trimmed || clean.length === 0 || !get().meals.some((m) => m.id === id)) return false;
          set((s) => ({ meals: s.meals.map((m) => (m.id === id ? { ...m, name: trimmed, items: clean } : m)) }));
          return true;
        },

        restoreMeal: (meal, index) => set((s) => (s.meals.some((m) => m.id === meal.id) ? {} : { meals: [...s.meals.slice(0, index), meal, ...s.meals.slice(index)] })),

        logMeal: (mealId, slot, date) => {
          const meal = get().meals.find((m) => m.id === mealId);
          if (!meal) return 0;
          let count = 0;
          for (const item of meal.items) {
            if (get().logFood({ foodId: item.foodId, grams: item.grams, slot, date, mealName: meal.name })) count++;
          }
          return count;
        },

        addGroceryItem: (name, amount, unit) => {
          const item = createGroceryItem(name, amount, unit, newId());
          if (!item) return false;
          set((s) => ({ groceryItems: mergeGroceryItem(s.groceryItems, item) }));
          return true;
        },

        addMealToGrocery: (mealId) => {
          const meal = get().meals.find((candidate) => candidate.id === mealId);
          if (!meal) return 0;
          const validItems = meal.items.filter((item) => get().foods[item.foodId] && item.grams > 0);
          if (validItems.length) set((s) => ({ groceryItems: addMealIngredients(s.groceryItems, validItems, s.foods, newId) }));
          return validItems.length;
        },

        updateGroceryAmount: (id, amount, unit) => {
          if (!Number.isFinite(amount) || amount <= 0 || !unit.trim()) return;
          set((s) => ({
            groceryItems: s.groceryItems.map((item) => item.id === id ? { ...item, quantity: { amount, unit: unit.trim() } } : item),
          }));
        },

        toggleGroceryItem: (id) => set((s) => ({ groceryItems: s.groceryItems.map((item) => item.id === id ? { ...item, checked: !item.checked } : item) })),
        removeGroceryItem: (id) => set((s) => ({ groceryItems: s.groceryItems.filter((item) => item.id !== id) })),

        setGroceryProduct: (id, product) => set((s) => ({
          groceryItems: s.groceryItems.map((item) => {
            if (item.id !== id) return item;
            const next = { ...item };
            delete next.packageSize;
            return {
              ...next,
              product: {
                id: product.id,
                name: product.name,
                source: product.source,
                ...(product.quality ? { quality: product.quality } : {}),
                ...(product.brand ? { brand: product.brand } : {}),
                ...(product.packageSize ? { packageSize: product.packageSize } : {}),
                per100g: { ...product.per100g },
                ...(product.basis ? { basis: product.basis } : {}),
              },
            };
          }),
        })),

        setGroceryPackageSize: (id, packageSize) => set((s) => ({
          groceryItems: s.groceryItems.map((item) => {
            if (item.id !== id) return item;
            if (!packageSize) {
              const next = { ...item };
              delete next.packageSize;
              return next;
            }
            if (!Number.isFinite(packageSize.amount) || packageSize.amount <= 0 || !packageSize.unit.trim()) return item;
            return { ...item, packageSize: { amount: packageSize.amount, unit: packageSize.unit.trim() } };
          }),
        })),

        clearCheckedGroceryItems: () => set((s) => ({ groceryItems: s.groceryItems.filter((item) => !item.checked) })),

        setTargets: (targets) => set({ targets }),

        setProfile: (profile) => set({ profile: profile && isValidProfile(profile) ? profile : null }),

        applyProfileTargets: () => {
          const p = get().profile;
          if (!isValidProfile(p)) return false;
          set({ targets: targetsFromProfile(p) });
          return true;
        },

        setPriorityNutrients: (keys) => {
          const clean = keys.filter((k, i) => MICRO_KEYS.includes(k) && keys.indexOf(k) === i).slice(0, MAX_PRIORITY);
          set({ priorityNutrients: clean });
        },

        addWorkouts: (list) => {
          const have = new Set(get().workouts.map((w) => w.id));
          const fresh = list.filter((w, i) => !have.has(w.id) && list.findIndex((x) => x.id === w.id) === i);
          if (fresh.length) set((s) => ({ workouts: [...s.workouts, ...fresh] }));
          return fresh.length;
        },

        removeWorkout: (id) => set((s) => ({ workouts: s.workouts.filter((w) => w.id !== id) })),
        moveWorkout: (id, date) => set((s) => ({ workouts: s.workouts.map((w) => (w.id === id ? shiftWorkout(w, date) : w)) })),

        addSession: (input) => {
          const session: PlannedSession = { ...input, id: newId(), durationMin: Math.round(input.durationMin) };
          if (!isValidSession(session) || get().trainingPlan.length >= MAX_SESSIONS) return null;
          set((s) => ({ trainingPlan: [...s.trainingPlan, session] }));
          return session;
        },

        removeSession: (id) => set((s) => ({ trainingPlan: s.trainingPlan.filter((x) => x.id !== id) })),

        addRace: (input) => {
          const race: Race = { ...input, id: newId(), name: input.name.trim() };
          if (!isValidRace(race) || get().races.length >= MAX_RACES) return null;
          set((s) => ({ races: [...s.races, race] }));
          return race;
        },

        removeRace: (id) => set((s) => ({ races: s.races.filter((x) => x.id !== id) })),

        setCheckIn: (date, feeling) => {
          const c: CheckIn = { id: date, date, feeling };
          if (!isValidCheckIn(c)) return;
          // Keep two weeks; older ones are not used.
          set((s) => ({ checkIns: [...s.checkIns.filter((x) => x.id !== date), c].sort((a, b) => a.date.localeCompare(b.date)).slice(-14) }));
        },

        resetAll: () => set({ ...INITIAL }),
      }),
      {
        name: DATA_KEY,
        version: DATA_VERSION,
        migrate: (state, version) => migrate(state, version) as AppState,
        onRehydrateStorage: () => (_state, error) => onOpened?.(error),
        storage: createJSONStorage(() => storage),
        partialize: (s) => ({
          foods: s.foods,
          foodSnapshots: s.foodSnapshots,
          entries: s.entries,
          meals: s.meals,
          groceryItems: s.groceryItems,
          favorites: s.favorites,
          targets: s.targets,
          profile: s.profile,
          priorityNutrients: s.priorityNutrients,
          workouts: s.workouts,
          trainingPlan: s.trainingPlan,
          races: s.races,
          checkIns: s.checkIns,
        }),
      },
    ),
  );
}
