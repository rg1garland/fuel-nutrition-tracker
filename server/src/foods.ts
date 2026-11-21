import { parseOffBarcode, parseOffSearch } from './off.js';
import { parseUsdaSearch } from './usda.js';
import type { Food } from './types.js';

export interface FoodsDeps {
  fetch: typeof fetch;
  /** Free key from api.data.gov. Without it only Open Food Facts is searched. */
  usdaKey?: string;
  now?: () => number;
  cacheMs?: number;
}

const UA = 'FuelNutritionTracker/0.1';
const OFF_FIELDS = 'code,product_name,brands,nutriments,serving_size,serving_quantity';

export function createFoodService(deps: FoodsDeps) {
  const now = deps.now ?? Date.now;
  const ttl = deps.cacheMs ?? 10 * 60_000;
  const cache = new Map<string, { at: number; value: unknown }>();

  async function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
    const hit = cache.get(key);
    if (hit && now() - hit.at < ttl) return hit.value as T;
    const value = await load();
    cache.set(key, { at: now(), value });
    if (cache.size > 500) cache.delete(cache.keys().next().value as string);
    return value;
  }

  async function getJson(url: string): Promise<unknown> {
    const res = await deps.fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(8000) });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`upstream ${res.status}`);
    return res.json();
  }

  /** Runs a lookup and treats a failure as "no results", so one slow database does not hide the other's. */
  const soft = async <T>(p: Promise<T>, fallback: T): Promise<{ value: T; failed: boolean }> => {
    try {
      return { value: await p, failed: false };
    } catch {
      return { value: fallback, failed: true };
    }
  };

  return {
    /** True when a USDA key is set, so everyday-food search is on. */
    usdaEnabled: Boolean(deps.usdaKey),
    /** Everyday foods first (USDA), then packaged products (Open Food Facts), without repeats. */
    async search(query: string): Promise<{ foods: Food[]; partial: boolean }> {
      const q = query.trim().slice(0, 100);
      return cached(`s:${q.toLowerCase()}`, async () => {
        const usdaUrl = deps.usdaKey
          ? `https://api.nal.usda.gov/fdc/v1/foods/search?api_key=${encodeURIComponent(deps.usdaKey)}&query=${encodeURIComponent(q)}&pageSize=15&dataType=Foundation,SR%20Legacy,Branded`
          : null;
        const offUrl = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=10&fields=${OFF_FIELDS}`;
        const [u, o] = await Promise.all([
          usdaUrl ? soft(getJson(usdaUrl).then(parseUsdaSearch), [] as Food[]) : Promise.resolve({ value: [] as Food[], failed: false }),
          soft(getJson(offUrl).then(parseOffSearch), [] as Food[]),
        ]);
        const seen = new Set<string>();
        const foods = [...u.value, ...o.value].filter((f) => {
          const k = f.barcode ? `b:${f.barcode.replace(/^0+/, '')}` : f.id;
          if (seen.has(k)) return false;
          seen.add(k);
          return true;
        });
        return { foods, partial: u.failed || o.failed };
      });
    },

    /** Packaged product by barcode: Open Food Facts first, then USDA branded foods. Null when neither knows it. */
    async barcode(code: string): Promise<Food | null> {
      return cached(`b:${code}`, async () => {
        const off = await soft(getJson(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=${OFF_FIELDS}`).then(parseOffBarcode), null as Food | null);
        if (off.value) return off.value;
        if (!deps.usdaKey) return null;
        const usda = await soft(
          getJson(`https://api.nal.usda.gov/fdc/v1/foods/search?api_key=${encodeURIComponent(deps.usdaKey)}&query=${encodeURIComponent(code)}&dataType=Branded&pageSize=5`).then(parseUsdaSearch),
          [] as Food[],
        );
        const stripped = code.replace(/^0+/, '');
        return usda.value.find((f) => f.barcode?.replace(/^0+/, '') === stripped) ?? null;
      });
    },
  };
}

export type FoodService = ReturnType<typeof createFoodService>;
