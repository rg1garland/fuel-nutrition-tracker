import { describe, expect, it } from 'vitest';
import { Accounts } from './accounts.js';
import { createHandler } from './app.js';
import { consoleMailer } from './mailer.js';
import { createFoodService } from './foods.js';
import { parseOffBarcode, parseOffProduct } from './off.js';
import { parseUsdaFood, parseUsdaSearch } from './usda.js';

const banana = {
  fdcId: 1105073, description: 'BANANAS, RAW',
  foodNutrients: [
    { nutrientNumber: '208', value: 89 }, { nutrientNumber: '203', value: 1.09 }, { nutrientNumber: '205', value: 22.8 },
    { nutrientNumber: '204', value: 0.33 }, { nutrientNumber: '306', value: 358 }, { nutrientNumber: '401', value: 8.7 }, { nutrientNumber: '999', value: 5 },
  ],
};
const spread = {
  code: '3017620422003', product_name: 'Hazelnut spread', brands: 'Nutella, Ferrero', serving_quantity: '15', serving_size: '15 g',
  nutriments: { 'energy-kcal_100g': 539, proteins_100g: 6.3, carbohydrates_100g: 57.5, fat_100g: 30.9, sodium_100g: 0.041, calcium_100g: 0.11, 'vitamin-d_100g': 0.000002 },
};

describe('USDA parsing', () => {
  it('maps nutrient numbers, ignores unknown ones and tidies shouting names', () => {
    const f = parseUsdaFood(banana)!;
    expect(f).toMatchObject({ id: 'usda:1105073', source: 'usda', name: 'Bananas, Raw' });
    expect(f.per100g).toEqual({ calories: 89, protein: 1.09, carbs: 22.8, fat: 0.33, potassium: 358, vitaminC: 8.7 });
    expect(f.servings).toEqual([{ label: '100 g', grams: 100 }]);
  });
  it('adds a branded serving when it is in grams', () => {
    const f = parseUsdaFood({ ...banana, fdcId: 2, brandOwner: 'ACME FOODS', servingSize: 28, servingSizeUnit: 'g', householdServingFullText: '1 bar', gtinUpc: '0123456789012' })!;
    expect(f.servings[1]).toEqual({ label: '1 bar (28 g)', grams: 28 });
    expect(f.brand).toBe('Acme Foods');
    expect(f.barcode).toBe('0123456789012');
  });
  it('skips foods with no macros, no id, or negative values', () => {
    expect(parseUsdaFood({ fdcId: 1, description: 'x', foodNutrients: [{ nutrientNumber: '401', value: 5 }] })).toBeNull();
    expect(parseUsdaFood({ description: 'x', foodNutrients: [{ nutrientNumber: '208', value: 5 }] })).toBeNull();
    expect(parseUsdaFood({ fdcId: 1, description: 'x', foodNutrients: [{ nutrientNumber: '208', value: -4 }] })).toBeNull();
    expect(parseUsdaSearch(null)).toEqual([]);
    expect(parseUsdaSearch({ foods: 'nope' })).toEqual([]);
  });
});

describe('Open Food Facts parsing', () => {
  it('converts grams to mg and mcg and takes the first brand', () => {
    const f = parseOffProduct(spread)!;
    expect(f).toMatchObject({ id: 'off:3017620422003', brand: 'Nutella', barcode: '3017620422003' });
    expect(f.per100g).toMatchObject({ calories: 539, sodium: 41, calcium: 110, vitaminD: 2 });
    expect(f.servings[1]).toEqual({ label: '1 serving (15 g)', grams: 15 });
  });
  it('falls back to kilojoules for calories', () => {
    expect(parseOffProduct({ code: '1', product_name: 'x', nutriments: { energy_100g: 418.4, fat_100g: 1 } })!.per100g.calories).toBe(100);
  });
  it('rejects products with no name or no macros, and unknown barcodes', () => {
    expect(parseOffProduct({ code: '1', product_name: ' ', nutriments: { fat_100g: 1 } })).toBeNull();
    expect(parseOffProduct({ code: '1', product_name: 'x', nutriments: {} })).toBeNull();
    expect(parseOffBarcode({ status: 0 })).toBeNull();
  });
});

function fakeFetch(routes: Record<string, () => Response>) {
  const calls: string[] = [];
  const f = (async (input: RequestInfo | URL) => {
    const url = String(input);
    calls.push(url);
    for (const [part, make] of Object.entries(routes)) if (url.includes(part)) return make();
    return new Response('{}', { status: 404 });
  }) as typeof fetch;
  return { f, calls };
}
const ok = (b: unknown) => () => new Response(JSON.stringify(b), { status: 200 });

describe('food service', () => {
  it('searches both databases, puts USDA first, and removes repeats by barcode', async () => {
    const { f } = fakeFetch({
      'api.nal.usda.gov': ok({ foods: [{ ...banana, gtinUpc: '3017620422003' }] }),
      'openfoodfacts': ok({ products: [spread, { ...spread, code: '5000', product_name: 'Other' }] }),
    });
    const svc = createFoodService({ fetch: f, usdaKey: 'k' });
    const r = await svc.search('banana');
    expect(r.foods.map((x) => x.id)).toEqual(['usda:1105073', 'off:5000']);
    expect(r.partial).toBe(false);
  });
  it('still answers when one database fails, and says so', async () => {
    const { f } = fakeFetch({ 'api.nal.usda.gov': () => new Response('x', { status: 500 }), 'openfoodfacts': ok({ products: [spread] }) });
    const r = await createFoodService({ fetch: f, usdaKey: 'k' }).search('spread');
    expect(r.foods.length).toBe(1);
    expect(r.partial).toBe(true);
  });
  it('searches only Open Food Facts without a USDA key', async () => {
    const { f, calls } = fakeFetch({ 'openfoodfacts': ok({ products: [spread] }) });
    await createFoodService({ fetch: f }).search('spread');
    expect(calls.some((c) => c.includes('usda'))).toBe(false);
  });
  it('caches repeat searches for ten minutes', async () => {
    const { f, calls } = fakeFetch({ 'openfoodfacts': ok({ products: [spread] }) });
    let t = 0;
    const svc = createFoodService({ fetch: f, now: () => t });
    await svc.search('Spread');
    await svc.search('spread');
    expect(calls.length).toBe(1);
    t = 11 * 60_000;
    await svc.search('spread');
    expect(calls.length).toBe(2);
  });
  it('finds a barcode in Open Food Facts, then falls back to USDA, then gives up', async () => {
    const off = fakeFetch({ 'openfoodfacts': ok({ status: 1, product: spread }) });
    expect((await createFoodService({ fetch: off.f }).barcode('3017620422003'))?.name).toBe('Hazelnut spread');
    const usda = fakeFetch({ 'openfoodfacts': ok({ status: 0 }), 'api.nal.usda.gov': ok({ foods: [{ ...banana, gtinUpc: '0012345678905' }] }) });
    expect((await createFoodService({ fetch: usda.f, usdaKey: 'k' }).barcode('12345678905'))?.id).toBe('usda:1105073');
    const none = fakeFetch({ 'openfoodfacts': ok({ status: 0 }) });
    expect(await createFoodService({ fetch: none.f, usdaKey: 'k' }).barcode('99999999')).toBeNull();
  });
});

describe('HTTP routes', () => {
  const { f } = fakeFetch({ 'openfoodfacts': ok({ products: [spread], status: 1, product: spread }) });
  const h = createHandler({ foods: createFoodService({ fetch: f }), accounts: new Accounts(':memory:'), mailer: consoleMailer, billing: null, appUrl: 'http://app.test', allowedOrigins: ['http://app.test'] });
  const get = (path: string, origin?: string) => h(new Request(`http://x${path}`, { headers: origin ? { origin } : {} }));

  it('answers health, search and barcode', async () => {
    expect((await get('/health')).status).toBe(200);
    expect(await (await get('/health')).json()).toEqual({ ok: true, usda: false });
    const s = await (await get('/api/foods/search?q=spread')).json();
    expect(s.foods[0].name).toBe('Hazelnut spread');
    expect((await (await get('/api/foods/barcode/3017620422003')).json()).food.id).toBe('off:3017620422003');
  });
  it('rejects short queries and bad barcodes', async () => {
    expect((await get('/api/foods/search?q=a')).status).toBe(400);
    expect((await get('/api/foods/barcode/123')).status).toBe(400);
    expect((await get('/api/foods/barcode/abc')).status).toBe(404);
    expect((await get('/nope')).status).toBe(404);
  });
  it('allows only listed browser origins', async () => {
    expect((await get('/health', 'http://app.test')).headers.get('access-control-allow-origin')).toBe('http://app.test');
    expect((await get('/health', 'http://evil.test')).headers.get('access-control-allow-origin')).toBeNull();
    expect((await h(new Request('http://x/health', { method: 'OPTIONS', headers: { origin: 'http://app.test' } }))).status).toBe(204);
  });
});
