import type { Nutrients } from './nutrients';

export type FoodSource = 'usda' | 'off' | 'custom';

/** Where a food's numbers come from. Set by the server; older saved foods derive it with `trustOf`. */
export type FoodQuality = 'verified' | 'label' | 'community';

export interface Serving {
  label: string;
  grams: number;
}

export interface Quantity {
  amount: number;
  unit: string;
}

/** Which USDA collection a food is from and how its values were obtained. */
export interface FoodOrigin {
  dataset: 'foundation' | 'sr_legacy' | 'survey' | 'branded';
  /** YYYY-MM or YYYY-MM-DD. */
  release?: string;
  /** How many of the listed values were measured in a lab, estimated from other data, or have no stated method. */
  measured?: number;
  estimated?: number;
  unstated?: number;
}

export interface Food {
  /** Stable id: `usda:<fdcId>`, `off:<barcode>` or `custom:<uuid>`. */
  id: string;
  source: FoodSource;
  quality?: FoodQuality;
  /** Set once household portions ("1 medium") have been fetched for a USDA reference food. */
  portionsChecked?: boolean;
  name: string;
  brand?: string;
  barcode?: string;
  /** Always includes a 100 g serving first. */
  servings: Serving[];
  per100g: Nutrients;
  /** Net product contents when the source provides a parseable package size. */
  packageSize?: Quantity;
  /** Set when the food is measured by volume: `per100g` is then per 100 ml, and every `grams` of it means millilitres. Never converted to weight, since that needs a density. */
  basis?: 'ml';
  /** Values that came from another record of the same product, when that record is of a different kind. */
  filledFrom?: { quality: FoodQuality; nutrients: (keyof Nutrients)[] }[];
  origin?: FoodOrigin;
  /** A custom food the person removed: hidden from lists, kept for the days and meals that use it. */
  archived?: boolean;
}

/** A food's name and numbers at the moment it was logged. Never changed once made. */
export interface FoodSnapshot {
  name: string;
  brand?: string;
  per100g: Nutrients;
  basis?: 'ml';
}

/** The size a person picked and how many, such as 2 × "1 large (50 g)". */
export interface LoggedServing extends Serving {
  count: number;
}

export type MealSlot = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export const MEAL_SLOTS: MealSlot[] = ['breakfast', 'lunch', 'dinner', 'snack'];

export interface LogEntry {
  id: string;
  /** Local calendar date, YYYY-MM-DD. */
  date: string;
  slot: MealSlot;
  foodId: string;
  /** The weight eaten (millilitres for a food measured by volume). All nutrition is worked out from this. */
  grams: number;
  /** How the amount was entered, when it was by size rather than weight. */
  serving?: LoggedServing;
  /** The numbers this entry counts, in `foodSnapshots`. Missing only on entries whose food was already gone. */
  snapshotId?: string;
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
