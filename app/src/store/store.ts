import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import { dateKey } from '../core/calc';
import { isValidProfile, targetsFromProfile, type Profile } from '../core/dailyValues';
import { MICRO_KEYS, type NutrientKey } from '../core/nutrients';
import { MAX_PRIORITY } from '../core/plans';
import { isValidRace, MAX_RACES, type Race } from '../core/races';
import { isValidCheckIn, type CheckIn } from '../core/recovery';
import { isValidSession, MAX_SESSIONS, type PlannedSession } from '../core/trainingPlan';
import type { Workout } from '../core/workouts';
import { DEFAULT_TARGETS, type Food, type LogEntry, type Meal, type MealItem, type MealSlot, type Targets } from '../core/types';
import { newId } from '../lib/ids';

export { DEFAULT_TARGETS };

export interface AppState {
  foods: Record<string, Food>;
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

  /** Saves or replaces a food so entries can refer to it later. */
  upsertFood: (food: Food) => void;
  logFood: (input: { foodId: string; grams: number; slot: MealSlot; date?: string; mealName?: string }) => LogEntry | null;
  updateEntry: (id: string, patch: Partial<Pick<LogEntry, 'grams' | 'slot'>>) => void;
  removeEntry: (id: string) => void;
  toggleFavorite: (foodId: string) => void;
  saveMeal: (name: string, items: MealItem[]) => Meal | null;
  deleteMeal: (id: string) => void;
  logMeal: (mealId: string, slot: MealSlot, date?: string) => number;
  setTargets: (t: Targets) => void;
  setProfile: (p: Profile | null) => void;
  /** Replaces the calorie and macro targets with ones worked out from the saved profile. Returns false without a valid profile. */
  applyProfileTargets: () => boolean;
  setPriorityNutrients: (keys: NutrientKey[]) => void;
  /** Adds imported workouts, skipping ones already present. Returns how many were new. */
  addWorkouts: (list: Workout[]) => number;
  removeWorkout: (id: string) => void;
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
  entries: [] as LogEntry[],
  meals: [] as Meal[],
  favorites: [] as string[],
  targets: DEFAULT_TARGETS,
  profile: null as Profile | null,
  priorityNutrients: [] as NutrientKey[],
  workouts: [] as Workout[],
  trainingPlan: [] as PlannedSession[],
  races: [] as Race[],
  checkIns: [] as CheckIn[],
};

export function createAppStore(storage: StateStorage, now: () => number = Date.now) {
  return create<AppState>()(
    persist(
      (set, get) => ({
        ...INITIAL,

        upsertFood: (food) => set((s) => ({ foods: { ...s.foods, [food.id]: food } })),

        logFood: ({ foodId, grams, slot, date, mealName }) => {
          if (!get().foods[foodId] || !(grams > 0)) return null;
          const entry: LogEntry = {
            id: newId(),
            date: date ?? dateKey(new Date(now())),
            slot,
            foodId,
            grams,
            loggedAt: now(),
            ...(mealName ? { mealName } : {}),
          };
          set((s) => ({ entries: [...s.entries, entry] }));
          return entry;
        },

        updateEntry: (id, patch) =>
          set((s) => ({
            entries: s.entries.map((e) => (e.id === id ? { ...e, ...(patch.grams && patch.grams > 0 ? { grams: patch.grams } : {}), ...(patch.slot ? { slot: patch.slot } : {}) } : e)),
          })),

        removeEntry: (id) => set((s) => ({ entries: s.entries.filter((e) => e.id !== id) })),

        toggleFavorite: (foodId) =>
          set((s) => ({ favorites: s.favorites.includes(foodId) ? s.favorites.filter((f) => f !== foodId) : [...s.favorites, foodId] })),

        saveMeal: (name, items) => {
          const clean = items.filter((i) => get().foods[i.foodId] && i.grams > 0);
          const trimmed = name.trim();
          if (!trimmed || clean.length === 0) return null;
          const meal: Meal = { id: newId(), name: trimmed, items: clean, createdAt: now() };
          set((s) => ({ meals: [...s.meals, meal] }));
          return meal;
        },

        deleteMeal: (id) => set((s) => ({ meals: s.meals.filter((m) => m.id !== id) })),

        logMeal: (mealId, slot, date) => {
          const meal = get().meals.find((m) => m.id === mealId);
          if (!meal) return 0;
          let count = 0;
          for (const item of meal.items) {
            if (get().logFood({ foodId: item.foodId, grams: item.grams, slot, date, mealName: meal.name })) count++;
          }
          return count;
        },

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
        name: 'fuel-data-v1',
        version: 1,
        storage: createJSONStorage(() => storage),
        partialize: (s) => ({
          foods: s.foods,
          entries: s.entries,
          meals: s.meals,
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
