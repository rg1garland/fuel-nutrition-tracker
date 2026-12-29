import { existsSync } from 'node:fs';
import { afterAll, describe, expect, it } from 'vitest';
import { createFoodService } from './foods.js';
import { NutritionCatalog } from './nutritionDb.js';

const PATH = process.env.NUTRITION_DB_PATH ?? 'data/nutrition.db';

/** Everyday searches against the imported USDA catalog. Skipped where the catalog has not been imported. */
describe.skipIf(!existsSync(PATH))('staple foods in the real catalog', () => {
  const catalog = existsSync(PATH) ? new NutritionCatalog(PATH) : undefined;
  afterAll(() => catalog?.close());
  const foods = createFoodService({ fetch: (async () => new Response('{"products":[]}')) as unknown as typeof fetch, nutrition: catalog });

  it.each([
    ['egg', /^Egg, whole, raw, fresh$/], ['eggs', /^Egg, whole, raw, fresh$/], ['large egg', /^Egg, whole, raw, fresh$/],
    ['apple', /^Apples?, raw/], ['apples', /^Apples, raw, with skin$/], ['banana', /^Bananas, raw$/], ['strawberry', /^Strawberries, raw$/],
    ['rice', /^Rice, cooked/], ['chicken breast', /^Chicken, breast, .*raw$/], ['milk', /^Milk, whole$/], ['oats', /^Oats/],
    ['salmon', /^Fish, salmon, raw$/], ['ground beef', /^Beef, ground/],
  ])('%s', async (query, plain) => {
    const names = (await foods.search(query)).foods.slice(0, 3).map((f) => f.name);
    expect(names.some((n) => plain.test(n)), names.join(' | ')).toBe(true);
  });

  it('has the egg sizes', async () => {
    expect((await foods.portions('171287')).map((s) => s.label)).toEqual(expect.arrayContaining(['1 small (38 g)', '1 medium (44 g)', '1 large (50 g)', '1 extra large (56 g)', '1 jumbo (63 g)']));
  });
});
