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
  it('uses USDA reference energy fallbacks and maps AOAC dietary fiber', () => {
    const f = parseUsdaFood({
      ...banana,
      foodNutrients: [
        { nutrientNumber: '958', value: 379.2 },
        { nutrientNumber: '268', value: 1590 },
        { nutrientNumber: '293', value: 11.95 },
        { nutrientNumber: '957', value: 381.2 },
        { nutrientNumber: '208', value: 389 },
      ],
    })!;
    expect(f.per100g).toMatchObject({ calories: 389, fiber: 11.95 });
  });
  it('reads Foundation total sugars, and prefers folate in dietary folate equivalents whatever the order', () => {
    const nutrients = [{ nutrientNumber: '208', value: 10 }, { nutrientNumber: '269.3', value: 4 }, { nutrientNumber: '435', value: 1198 }, { nutrientNumber: '417', value: 714 }];
    for (const foodNutrients of [nutrients, [...nutrients].reverse()]) {
      expect(parseUsdaFood({ ...banana, foodNutrients })!.per100g).toMatchObject({ sugar: 4, folate: 1198 });
    }
    expect(parseUsdaFood({ ...banana, foodNutrients: [{ nutrientNumber: '208', value: 10 }, { nutrientNumber: '417', value: 20 }] })!.per100g.folate).toBe(20);
  });
  it('drops the USDA distribution program note from names', () => {
    expect(parseUsdaFood({ ...banana, description: "Apples, raw, with skin (Includes foods for USDA's Food Distribution Program)" })!.name).toBe('Apples, raw, with skin');
  });
  it('converts kJ to kcal when USDA supplies no kcal value', () => {
    const f = parseUsdaFood({
      ...banana,
      foodNutrients: [{ nutrientNumber: '268', value: 418.4 }],
    })!;
    expect(f.per100g.calories).toBeCloseTo(100);
  });
  it('adds a branded serving when it is in grams', () => {
    const f = parseUsdaFood({ ...banana, fdcId: 2, brandOwner: 'ACME FOODS', servingSize: 28, servingSizeUnit: 'g', householdServingFullText: '1 bar', gtinUpc: '0123456789012' })!;
    expect(f.servings[1]).toEqual({ label: '1 bar (28 g)', grams: 28 });
    expect(f.brand).toBe('Acme Foods');
    expect(f.barcode).toBe('0123456789012');
  });
  it('marks reference data verified, branded data label, and Open Food Facts community', () => {
    expect(parseUsdaFood({ ...banana, dataType: 'Foundation' })!.quality).toBe('verified');
    expect(parseUsdaFood({ ...banana, dataType: 'SR Legacy' })!.quality).toBe('verified');
    expect(parseUsdaFood({ ...banana, dataType: 'Survey (FNDDS)', description: 'LASAGNA WITH MEAT' })).toMatchObject({ quality: 'verified', name: 'Lasagna With Meat' });
    expect(parseUsdaFood({ ...banana, dataType: 'Branded' })!.quality).toBe('label');
    expect(parseUsdaFood({ ...banana, brandOwner: 'ACME' })!.quality).toBe('label');
    expect(parseOffProduct({ code: '1', product_name: 'Bar', nutriments: { 'energy-kcal_100g': 400 } })!.quality).toBe('community');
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
  it('parses reliable net package sizes without mistaking serving sizes for package sizes', () => {
    expect(parseOffProduct({ ...spread, code: '2', quantity: '6 x 50 g' })?.packageSize).toEqual({ amount: 300, unit: 'g' });
    expect(parseOffProduct({ ...spread, code: '3', quantity: '1,5 L' })?.packageSize).toEqual({ amount: 1.5, unit: 'l' });
    expect(parseOffProduct({ ...spread, code: '4', product_quantity: 750, product_quantity_unit: 'ml' })?.packageSize).toEqual({ amount: 750, unit: 'ml' });
    expect(parseOffProduct({ ...spread, code: '5', quantity: '0 g' })).not.toHaveProperty('packageSize');
    expect(parseOffProduct(spread)).not.toHaveProperty('packageSize');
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
  it('reports missing keys and independently detects upstream failures', async () => {
    const healthy = createFoodService({
      fetch: fakeFetch({ 'api.nal.usda.gov': ok({ foods: [] }), 'openfoodfacts': ok({ products: [] }) }).f,
      usdaKey: 'key',
    });
    await expect(healthy.health()).resolves.toEqual({ usda: 'available', openFoodFacts: 'available', nutrition: 'missing' });

    const usdaDown = createFoodService({
      fetch: fakeFetch({ 'api.nal.usda.gov': () => new Response('{}', { status: 503 }), 'openfoodfacts': ok({ products: [] }) }).f,
      usdaKey: 'key',
    });
    await expect(usdaDown.health()).resolves.toEqual({ usda: 'failing', openFoodFacts: 'available', nutrition: 'missing' });

    const offDown = createFoodService({
      fetch: fakeFetch({ 'api.nal.usda.gov': ok({ foods: [] }), 'openfoodfacts': () => new Response('{}', { status: 503 }) }).f,
      usdaKey: 'key',
    });
    await expect(offDown.health()).resolves.toEqual({ usda: 'available', openFoodFacts: 'failing', nutrition: 'missing' });

    const noKey = createFoodService({ fetch: fakeFetch({ 'openfoodfacts': ok({ products: [] }) }).f });
    await expect(noKey.health()).resolves.toEqual({ usda: 'missing_key', openFoodFacts: 'available', nutrition: 'missing' });
  });

  it('searches both databases and removes repeats by barcode', async () => {
    const { f } = fakeFetch({
      'api.nal.usda.gov': ok({ foods: [{ ...banana, gtinUpc: '3017620422003' }] }),
      'openfoodfacts': ok({ products: [spread, { ...spread, code: '5000', product_name: 'Other' }] }),
    });
    const svc = createFoodService({ fetch: f, usdaKey: 'k' });
    const r = await svc.search('banana');
    // The USDA banana shares the spread's barcode in this fixture, so they are one product; the fuller Open Food Facts record is kept.
    expect(r.foods.map((x) => x.id)).toEqual(['off:3017620422003', 'off:5000']);
    expect(r.partial).toBe(false);
  });
  it('searches the local catalog without a USDA key and reports local failures as partial', async () => {
    const localFood = {
      id: 'usda:1', source: 'usda' as const, quality: 'verified' as const,
      name: 'Oats, rolled', servings: [{ label: '100 g', grams: 100 }],
      per100g: { calories: 389, protein: 16.9, carbs: 66.3, fat: 6.9 },
    };
    const { f } = fakeFetch({ 'openfoodfacts': ok({ products: [] }) });
    const calls: [string, number | undefined][] = [];
    const local = createFoodService({
      fetch: f,
      nutrition: {
        search: (query, limit) => {
          calls.push([query, limit]);
          return [localFood];
        },
      },
    });
    await expect(local.search('rolled oats')).resolves.toEqual({ foods: [localFood], partial: false });
    expect(calls).toEqual([['rolled oats', 25]]);
    await expect(local.health()).resolves.toMatchObject({ nutrition: 'available', usda: 'missing_key' });

    const failing = createFoodService({
      fetch: f,
      nutrition: { search: () => { throw new Error('local database failed'); } },
    });
    await expect(failing.search('oats')).resolves.toMatchObject({ foods: [], partial: true });
  });
  it('leaves out foods whose numbers cannot be right, but still returns a scanned barcode with doubtful calories', async () => {
    const impossible = { code: '7', product_name: 'Impossible bar', nutriments: { 'energy-kcal_100g': 1500, proteins_100g: 10 } };
    const doubtful = { code: '8', product_name: 'Odd bar', nutriments: { 'energy-kcal_100g': 50, proteins_100g: 20, carbohydrates_100g: 40, fat_100g: 20 } };
    const search = fakeFetch({ 'openfoodfacts': ok({ products: [impossible, doubtful, spread] }) });
    const r = await createFoodService({ fetch: search.f }).search('bar');
    expect(r.foods.map((x) => x.id)).toEqual(['off:3017620422003']);
    const scan = fakeFetch({ 'openfoodfacts': ok({ status: 1, product: doubtful }) });
    expect((await createFoodService({ fetch: scan.f }).barcode('8'))?.id).toBe('off:8');
  });
  it('asks USDA for reference foods (Foundation, SR Legacy, survey dishes) and branded foods separately', async () => {
    const { f, calls } = fakeFetch({ 'api.nal.usda.gov': ok({ foods: [] }), 'openfoodfacts': ok({ products: [] }) });
    await createFoodService({ fetch: f, usdaKey: 'k' }).search('lasagna');
    const usda = calls.filter((c) => c.includes('api.nal.usda.gov'));
    expect(usda).toHaveLength(2);
    expect(usda.some((c) => c.includes('dataType=Foundation,SR%20Legacy,Survey%20(FNDDS)') && c.includes('pageSize=25'))).toBe(true);
    expect(usda.some((c) => c.includes('dataType=Branded') && c.includes('pageSize=25'))).toBe(true);
  });
  it('fetches household portions for a USDA food, caches them, and gives none on failure or without a key', async () => {
    const { f, calls } = fakeFetch({ '/fdc/v1/food/1105073': ok({ foodPortions: [{ portionDescription: '1 medium', gramWeight: 118 }] }) });
    const svc = createFoodService({ fetch: f, usdaKey: 'k' });
    expect(await svc.portions('1105073')).toEqual([{ label: '1 medium (118 g)', grams: 118 }]);
    await svc.portions('1105073');
    expect(calls).toHaveLength(1);
    expect(await svc.portions('abc')).toEqual([]);
    expect(await createFoodService({ fetch: f }).portions('1105073')).toEqual([]);
    const down = fakeFetch({ '/fdc/v1/food/': () => new Response('x', { status: 500 }) });
    expect(await createFoodService({ fetch: down.f, usdaKey: 'k' }).portions('5')).toEqual([]);
  });
  it('uses local portions first, without a key or a network call', async () => {
    const large = { label: '1 large (50 g)', grams: 50 };
    const nutrition = { search: () => [], portions: (id: number) => (id === 171287 ? [large] : []) };
    const { f, calls } = fakeFetch({ '/fdc/v1/food/': ok({ foodPortions: [{ portionDescription: '1 cup', gramWeight: 240 }] }) });
    expect(await createFoodService({ fetch: f, nutrition }).portions('171287')).toEqual([large]);
    expect(await createFoodService({ fetch: f, nutrition, usdaKey: 'k' }).portions('171287')).toEqual([large]);
    expect(calls).toEqual([]);
    expect(await createFoodService({ fetch: f, nutrition, usdaKey: 'k' }).portions('5')).toEqual([{ label: '1 cup (240 g)', grams: 240 }]);
  });
  it('does not call a barcode unknown, or remember it, while a database is down', async () => {
    let up = false;
    const { f } = fakeFetch({ 'openfoodfacts': () => (up ? ok({ status: 1, product: spread })() : new Response('x', { status: 503 })) });
    const svc = createFoodService({ fetch: f, usdaKey: 'k' });
    await expect(svc.barcode('3017620422003')).rejects.toThrow(/did not answer/);
    up = true;
    expect((await svc.barcode('3017620422003'))?.id).toBe('off:3017620422003');
  });
  it('does not remember a search that was missing a database', async () => {
    let up = false;
    const { f } = fakeFetch({ 'openfoodfacts': () => (up ? ok({ products: [spread] })() : new Response('x', { status: 503 })) });
    const svc = createFoodService({ fetch: f });
    expect(await svc.search('spread')).toEqual({ foods: [], partial: true });
    up = true;
    expect(await svc.search('spread')).toMatchObject({ partial: false, foods: [{ id: 'off:3017620422003' }] });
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
    const health = await get('/health');
    expect(health.status).toBe(200);
    expect(await health.json()).toEqual({
      ok: true,
      service: 'fuel',
      usda: false,
      databases: { usda: 'missing_key', openFoodFacts: 'available', nutrition: 'missing' },
    });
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
  it('answers 503, not 404, when a barcode could not be checked', async () => {
    const down = fakeFetch({ 'openfoodfacts': () => new Response('x', { status: 503 }) });
    const h2 = createHandler({ foods: createFoodService({ fetch: down.f }), accounts: new Accounts(':memory:'), mailer: consoleMailer, billing: null, appUrl: 'http://app.test', allowedOrigins: [] });
    expect((await h2(new Request('http://x/api/foods/barcode/3017620422003'))).status).toBe(503);
  });
  it('allows only listed browser origins', async () => {
    expect((await get('/health', 'http://app.test')).headers.get('access-control-allow-origin')).toBe('http://app.test');
    expect((await get('/health', 'http://evil.test')).headers.get('access-control-allow-origin')).toBeNull();
    expect((await h(new Request('http://x/health', { method: 'OPTIONS', headers: { origin: 'http://app.test' } }))).status).toBe(204);
  });
});
