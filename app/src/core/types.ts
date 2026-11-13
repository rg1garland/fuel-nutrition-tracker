import type { Nutrients } from './nutrients';

export type FoodSource = 'usda' | 'off' | 'custom';

export interface Serving {
  label: string;
  grams: number;
}

export interface Food {
  /** Stable id: `usda:<fdcId>`, `off:<barcode>` or `custom:<uuid>`. */
  id: string;
  source: FoodSource;
  name: string;
  brand?: string;
  barcode?: string;
  /** Always includes a 100 g serving first. */
  servings: Serving[];
  per100g: Nutrients;
}

export type MealSlot = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export const MEAL_SLOTS: MealSlot[] = ['breakfast', 'lunch', 'dinner', 'snack'];

export interface LogEntry {
  id: string;
  /** Local calendar date, YYYY-MM-DD. */
  date: string;
  slot: MealSlot;
  foodId: string;
  grams: number;
  loggedAt: number;
  /** Set when the entry came from logging a saved meal. */
  mealName?: string;
}

export interface MealItem {
  foodId: string;
  grams: number;
}

export interface Meal {
  id: string;
  name: string;
  items: MealItem[];
  createdAt: number;
}

export interface Targets {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

export const DEFAULT_TARGETS: Targets = { calories: 2000, protein: 100, carbs: 250, fat: 67 };
