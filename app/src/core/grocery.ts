import { NUTRIENTS, type Nutrients } from './nutrients';
import type { Food, FoodQuality, FoodSource, MealItem, Quantity } from './types';

export const GROCERY_AISLES = ['Produce', 'Meat & seafood', 'Dairy & eggs', 'Bakery', 'Pantry', 'Frozen', 'Other'] as const;
export type GroceryAisle = (typeof GROCERY_AISLES)[number];

export interface GroceryProduct {
  id: string;
  name: string;
  source: FoodSource;
  quality?: FoodQuality;
  brand?: string;
  packageSize?: Quantity;
  per100g?: Nutrients;
  /** "ml" when `per100g` is per 100 ml. */
  basis?: 'ml';
}

export interface GroceryItem {
  id: string;
  name: string;
  quantity: Quantity;
  aisle: GroceryAisle;
  checked: boolean;
  product?: GroceryProduct;
  packageSize?: Quantity;
  nutritionPer100g?: Nutrients;
  nutritionBasis?: 'ml';
}

export interface GroceryNutritionEstimate {
  days: number;
  totals: Nutrients;
  dailyAverage: Nutrients;
  estimatedItems: number;
  unestimatedItems: number;
}

export const GROCERY_WEEK_DAYS = 7;

const UNIT_ALIASES: Record<string, string> = {
  gram: 'g', grams: 'g',
  kilogram: 'kg', kilograms: 'kg',
  ounce: 'oz', ounces: 'oz',
  pound: 'lb', pounds: 'lb', lbs: 'lb',
  milliliter: 'ml', milliliters: 'ml', millilitre: 'ml', millilitres: 'ml',
  liter: 'l', liters: 'l', litre: 'l', litres: 'l',
  each: 'each', ea: 'each', piece: 'each', pieces: 'each', count: 'each',
  package: 'package', packages: 'package', pack: 'package', packs: 'package',
  cups: 'cup', cans: 'can', bottles: 'bottle', bunches: 'bunch', boxes: 'box', jars: 'jar',
  tablespoons: 'tbsp', tablespoon: 'tbsp', teaspoons: 'tsp', teaspoon: 'tsp',
};

const UNIT_BASE: Record<string, { dimension: string; factor: number }> = {
  g: { dimension: 'mass', factor: 1 },
  kg: { dimension: 'mass', factor: 1000 },
  oz: { dimension: 'mass', factor: 28.349523125 },
  lb: { dimension: 'mass', factor: 453.59237 },
  ml: { dimension: 'volume', factor: 1 },
  l: { dimension: 'volume', factor: 1000 },
  each: { dimension: 'count', factor: 1 },
  package: { dimension: 'package', factor: 1 },
};

const cleanName = (name: string) => name.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const cleanUnit = (unit: string) => {
  const raw = unit.trim().toLowerCase().replace(/\.+$/, '');
  return UNIT_ALIASES[raw] ?? raw;
};

function unitInfo(unit: string) {
  const normalized = cleanUnit(unit);
  return UNIT_BASE[normalized] ?? { dimension: `custom:${normalized}`, factor: 1 };
}

export function convertQuantity(amount: number, fromUnit: string, toUnit: string): number | null {
  if (!Number.isFinite(amount) || amount < 0) return null;
  const from = unitInfo(fromUnit);
  const to = unitInfo(toUnit);
  if (from.dimension !== to.dimension) return null;
  return (amount * from.factor) / to.factor;
}

export function guessAisle(name: string): GroceryAisle {
  const n = cleanName(name);
  if (/\b(frozen|ice cream|gelato)\b/.test(n)) return 'Frozen';
  if (/\b(apple|apples|banana|bananas|berry|berries|blueberr|raspberr|strawberr|orange|lemon|lime|grape|pear|peach|mango|pineapple|avocado|tomato|potato|onion|garlic|spinach|lettuce|kale|broccoli|carrot|celery|pepper|cucumber|zucchini|mushroom|herb|cilantro|parsley)\b/.test(n)) return 'Produce';
  if (/\b(chicken|turkey|beef|pork|lamb|fish|salmon|tuna|shrimp|seafood|sausage|bacon|steak)\b/.test(n)) return 'Meat & seafood';
  if (/\b(milk|cheese|yogurt|yoghurt|butter|cream|egg|eggs)\b/.test(n)) return 'Dairy & eggs';
  if (/\b(bread|bagel|bun|roll|muffin|croissant|tortilla|pita)\b/.test(n)) return 'Bakery';
  if (/\b(oat|oats|rice|pasta|noodle|bean|beans|lentil|flour|cereal|granola|oil|vinegar|sauce|spice|sugar|salt|broth|stock|canned|can)\b/.test(n)) return 'Pantry';
  return 'Other';
}

export function createGroceryItem(name: string, amount: number, unit: string, id: string): GroceryItem | null {
  const trimmed = name.trim();
  if (!trimmed || !Number.isFinite(amount) || amount <= 0 || !unit.trim()) return null;
  return { id, name: trimmed, quantity: { amount, unit: unit.trim() }, aisle: guessAisle(trimmed), checked: false };
}

export function addGroceryItem(items: GroceryItem[], incoming: GroceryItem): GroceryItem[] {
  const name = cleanName(incoming.name);
  const index = items.findIndex((item) => cleanName(item.name) === name && convertQuantity(incoming.quantity.amount, incoming.quantity.unit, item.quantity.unit) !== null);
  if (index < 0) return [...items, incoming];
  return items.map((item, i) => {
    if (i !== index) return item;
    const converted = convertQuantity(incoming.quantity.amount, incoming.quantity.unit, item.quantity.unit);
    if (converted === null) return item;
    return {
      ...item,
      quantity: { ...item.quantity, amount: Math.round((item.quantity.amount + converted) * 1000) / 1000 },
      checked: false,
      ...(!item.nutritionPer100g && incoming.nutritionPer100g ? { nutritionPer100g: incoming.nutritionPer100g, ...(incoming.nutritionBasis ? { nutritionBasis: incoming.nutritionBasis } : {}) } : {}),
    };
  });
}

export function addMealIngredients(items: GroceryItem[], ingredients: MealItem[], foods: Record<string, Food>, id: () => string): GroceryItem[] {
  return ingredients.reduce((out, ingredient) => {
    const food = foods[ingredient.foodId];
    if (!food || ingredient.grams <= 0) return out;
    const item = createGroceryItem(food.name, ingredient.grams, food.basis ?? 'g', id());
    return item ? addGroceryItem(out, { ...item, nutritionPer100g: { ...food.per100g }, ...(food.basis ? { nutritionBasis: food.basis } : {}) }) : out;
  }, items);
}

export function weeklyGroceryNutrition(items: GroceryItem[]): GroceryNutritionEstimate {
  const totals: Nutrients = {};
  let estimatedItems = 0;
  for (const item of items) {
    const per100g = item.product?.per100g ?? item.nutritionPer100g;
    const basis = item.product?.per100g ? item.product.basis : item.nutritionBasis;
    const grams = convertQuantity(item.quantity.amount, item.quantity.unit, basis ?? 'g');
    if (!per100g || grams === null) continue;
    let hasNutrients = false;
    for (const nutrient of NUTRIENTS) {
      const amount = per100g[nutrient.key];
      if (typeof amount !== 'number' || !Number.isFinite(amount)) continue;
      totals[nutrient.key] = (totals[nutrient.key] ?? 0) + amount * grams / 100;
      hasNutrients = true;
    }
    if (hasNutrients) estimatedItems++;
  }
  const dailyAverage: Nutrients = {};
  for (const nutrient of NUTRIENTS) {
    const amount = totals[nutrient.key];
    if (typeof amount === 'number') dailyAverage[nutrient.key] = amount / GROCERY_WEEK_DAYS;
  }
  return {
    days: GROCERY_WEEK_DAYS,
    totals,
    dailyAverage,
    estimatedItems,
    unestimatedItems: items.length - estimatedItems,
  };
}

export function groupByAisle(items: GroceryItem[]): { aisle: GroceryAisle; items: GroceryItem[] }[] {
  return GROCERY_AISLES.map((aisle) => ({ aisle, items: items.filter((item) => item.aisle === aisle) })).filter((group) => group.items.length > 0);
}

export function packageCount(quantity: Quantity, packageSize: Quantity | undefined): number | null {
  if (!packageSize || !Number.isFinite(packageSize.amount) || packageSize.amount <= 0) return null;
  const amountInPackageUnit = convertQuantity(quantity.amount, quantity.unit, packageSize.unit);
  return amountInPackageUnit === null ? null : Math.max(1, Math.ceil(amountInPackageUnit / packageSize.amount - 1e-9));
}

export function formatQuantity(quantity: Quantity): string {
  return `${Number(quantity.amount.toFixed(3))} ${quantity.unit}`;
}

export function groceryProductSource(product: GroceryProduct): string {
  if (product.source === 'off') return 'Open Food Facts';
  return product.quality === 'label' ? 'USDA Branded' : 'USDA';
}

const csvCell = (value: string | number | boolean) => `"${String(value).replace(/"/g, '""')}"`;

export function groceryText(items: GroceryItem[]): string {
  return groupByAisle(items).map(({ aisle, items: group }) => [
    `${aisle}:`,
    ...group.map((item) => {
      const product = item.product;
      const count = packageCount(item.quantity, item.packageSize ?? product?.packageSize);
      return `- [${item.checked ? 'x' : ' '}] ${formatQuantity(item.quantity)} ${item.name}${product ? ` — ${product.name}${count ? ` (${count} ${count === 1 ? 'package' : 'packages'})` : ''} [${groceryProductSource(product)}]` : ''}`;
    }),
  ].join('\n')).join('\n\n');
}

export function groceryCsv(items: GroceryItem[]): string {
  const rows = [
    ['aisle', 'item', 'amount', 'unit', 'checked', 'product', 'product_source', 'package_amount', 'package_unit', 'packages_needed'],
    ...items.map((item) => {
      const product = item.product;
      const size = item.packageSize ?? product?.packageSize;
      return [
        item.aisle,
        item.name,
        item.quantity.amount,
        item.quantity.unit,
        item.checked,
        product?.name ?? '',
        product ? groceryProductSource(product) : '',
        size?.amount ?? '',
        size?.unit ?? '',
        packageCount(item.quantity, size) ?? '',
      ];
    }),
  ];
  return rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
}
