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

export interface Food {
  id: string;
  source: 'usda' | 'off' | 'custom';
  name: string;
  brand?: string;
  barcode?: string;
  servings: Serving[];
  per100g: Nutrients;
}
