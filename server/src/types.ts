/** Same shapes the app uses (app/src/core). Kept as plain JSON so the two sides only share a wire format. */
export interface Serving {
  label: string;
  grams: number;
}

export type NutrientKey =
  | 'calories' | 'protein' | 'carbs' | 'fat' | 'fiber' | 'sugar' | 'saturatedFat' | 'cholesterol' | 'sodium'
  | 'potassium' | 'calcium' | 'iron' | 'magnesium' | 'zinc' | 'phosphorus' | 'selenium' | 'copper' | 'manganese'
  | 'iodine' | 'vitaminA' | 'vitaminC' | 'vitaminD' | 'vitaminE' | 'vitaminK' | 'thiamin' | 'riboflavin' | 'niacin'
  | 'vitaminB6' | 'folate' | 'vitaminB12' | 'choline';

export type Nutrients = Partial<Record<NutrientKey, number>>;

/** Where the numbers come from: USDA reference data, a manufacturer label, or crowd-sourced. */
export type FoodQuality = 'verified' | 'label' | 'community';

/** Which USDA collection a food is from, and how its values were obtained when the source says. */
export interface FoodOrigin {
  dataset: 'foundation' | 'sr_legacy' | 'survey' | 'branded';
  release?: string;
  measured?: number;
  estimated?: number;
  unstated?: number;
}

export interface Food {
  id: string;
  source: 'usda' | 'off' | 'custom';
  quality?: FoodQuality;
  name: string;
  brand?: string;
  barcode?: string;
  servings: Serving[];
  per100g: Nutrients;
  packageSize?: { amount: number; unit: string };
  /** Set when the food is measured by volume: `per100g` is then per 100 ml and serving `grams` are millilitres. Never converted to weight, since that needs a density. */
  basis?: 'ml';
  /** Values that came from another record of the same product, when that record is of a different kind. */
  filledFrom?: { quality: FoodQuality; nutrients: NutrientKey[] }[];
  origin?: FoodOrigin;
}
