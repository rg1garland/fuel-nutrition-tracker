import { create } from 'zustand';
import { mergeFresh } from '../core/foodList';
import { deepEqual } from '../core/sync';
import type { Food } from '../core/types';
import { useStore } from '../store';

/** Foods that were opened but not used yet. In memory only: a food is saved (and synced) once it is logged or made a favorite. */
const useViewed = create<{ foods: Record<string, Food> }>(() => ({ foods: {} }));

/** Keeps the latest version of a food: in the saved foods when it is one of them, otherwise in memory. */
export function keepFood(food: Food): void {
  const saved = useStore.getState().foods[food.id];
  if (!saved) return useViewed.setState((s) => ({ foods: { ...s.foods, [food.id]: s.foods[food.id] ? mergeFresh(s.foods[food.id], food) : food } }));
  const next = mergeFresh(saved, food);
  if (!deepEqual(next, saved)) useStore.getState().upsertFood(next);
}

/** Saves a viewed food, so entries and favorites can refer to it. */
export function saveFood(food: Food): void {
  if (!useStore.getState().foods[food.id]) useStore.getState().upsertFood(food);
}

export function useFood(id: string): Food | undefined {
  const saved = useStore((s) => s.foods[id]);
  const viewed = useViewed((s) => s.foods[id]);
  return saved ?? viewed;
}
