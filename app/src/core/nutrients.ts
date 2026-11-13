export type NutrientGroup = 'macro' | 'other' | 'vitamin' | 'mineral';

export interface NutrientInfo {
  key: NutrientKey;
  label: string;
  unit: 'kcal' | 'g' | 'mg' | 'mcg';
  group: NutrientGroup;
  /** FDA Daily Value for a 2,000 calorie diet, used when we know nothing else about the person. Absent when there is none. */
  dv?: number;
}

export const NUTRIENTS = [
  { key: 'calories', label: 'Calories', unit: 'kcal', group: 'macro', dv: 2000 },
  { key: 'protein', label: 'Protein', unit: 'g', group: 'macro', dv: 50 },
  { key: 'carbs', label: 'Carbs', unit: 'g', group: 'macro', dv: 275 },
  { key: 'fat', label: 'Fat', unit: 'g', group: 'macro', dv: 78 },
  { key: 'fiber', label: 'Fiber', unit: 'g', group: 'other', dv: 28 },
  { key: 'sugar', label: 'Sugar', unit: 'g', group: 'other' },
  { key: 'saturatedFat', label: 'Saturated fat', unit: 'g', group: 'other', dv: 20 },
  { key: 'cholesterol', label: 'Cholesterol', unit: 'mg', group: 'other', dv: 300 },
  { key: 'sodium', label: 'Sodium', unit: 'mg', group: 'mineral', dv: 2300 },
  { key: 'potassium', label: 'Potassium', unit: 'mg', group: 'mineral', dv: 4700 },
  { key: 'calcium', label: 'Calcium', unit: 'mg', group: 'mineral', dv: 1300 },
  { key: 'iron', label: 'Iron', unit: 'mg', group: 'mineral', dv: 18 },
  { key: 'magnesium', label: 'Magnesium', unit: 'mg', group: 'mineral', dv: 420 },
  { key: 'zinc', label: 'Zinc', unit: 'mg', group: 'mineral', dv: 11 },
  { key: 'phosphorus', label: 'Phosphorus', unit: 'mg', group: 'mineral', dv: 1250 },
  { key: 'selenium', label: 'Selenium', unit: 'mcg', group: 'mineral', dv: 55 },
  { key: 'copper', label: 'Copper', unit: 'mg', group: 'mineral', dv: 0.9 },
  { key: 'manganese', label: 'Manganese', unit: 'mg', group: 'mineral', dv: 2.3 },
  { key: 'iodine', label: 'Iodine', unit: 'mcg', group: 'mineral', dv: 150 },
  { key: 'vitaminA', label: 'Vitamin A', unit: 'mcg', group: 'vitamin', dv: 900 },
  { key: 'vitaminC', label: 'Vitamin C', unit: 'mg', group: 'vitamin', dv: 90 },
  { key: 'vitaminD', label: 'Vitamin D', unit: 'mcg', group: 'vitamin', dv: 20 },
  { key: 'vitaminE', label: 'Vitamin E', unit: 'mg', group: 'vitamin', dv: 15 },
  { key: 'vitaminK', label: 'Vitamin K', unit: 'mcg', group: 'vitamin', dv: 120 },
  { key: 'thiamin', label: 'Thiamin (B1)', unit: 'mg', group: 'vitamin', dv: 1.2 },
  { key: 'riboflavin', label: 'Riboflavin (B2)', unit: 'mg', group: 'vitamin', dv: 1.3 },
  { key: 'niacin', label: 'Niacin (B3)', unit: 'mg', group: 'vitamin', dv: 16 },
  { key: 'vitaminB6', label: 'Vitamin B6', unit: 'mg', group: 'vitamin', dv: 1.7 },
  { key: 'folate', label: 'Folate', unit: 'mcg', group: 'vitamin', dv: 400 },
  { key: 'vitaminB12', label: 'Vitamin B12', unit: 'mcg', group: 'vitamin', dv: 2.4 },
  { key: 'choline', label: 'Choline', unit: 'mg', group: 'vitamin', dv: 550 },
] as const satisfies readonly {
  key: string;
  label: string;
  unit: NutrientInfo['unit'];
  group: NutrientGroup;
  dv?: number;
}[];

export type NutrientKey = (typeof NUTRIENTS)[number]['key'];

/** Amount per food or per day, by nutrient. A missing key means "not reported", which is different from zero. */
export type Nutrients = Partial<Record<NutrientKey, number>>;

export const NUTRIENT_BY_KEY = Object.fromEntries(NUTRIENTS.map((n) => [n.key, n])) as Record<NutrientKey, NutrientInfo>;

export const MACRO_KEYS: NutrientKey[] = ['calories', 'protein', 'carbs', 'fat'];

/** Everything shown under "Vitamins and minerals": all nutrients except the four macros. */
export const MICRO_KEYS: NutrientKey[] = NUTRIENTS.map((n) => n.key).filter((k) => !MACRO_KEYS.includes(k));

export function isNutrientKey(k: string): k is NutrientKey {
  return k in NUTRIENT_BY_KEY;
}
