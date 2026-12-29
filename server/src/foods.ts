import { parseOffBarcode, parseOffSearch } from './off.js';
import { mergeDuplicates } from './dedupe.js';
import { rankSearch } from './rank.js';
import { keepForBarcode, keepForSearch } from './validate.js';
import { parseUsdaPortions } from './portions.js';
import { parseUsdaSearch } from './usda.js';
import type { Food, Serving } from './types.js';

export interface FoodsDeps {
  fetch: typeof fetch;
  /** Free key from api.data.gov. Without it USDA's remote API is not searched. */
  usdaKey?: string;
  /** Optional local USDA catalog. */
  nutrition?: { search(query: string, limit?: number): Food[]; portions?(fdcId: number): Serving[] };
  now?: () => number;
  cacheMs?: number;
}

/** A food database did not answer, so "not found" would be a guess. */
export class UpstreamError extends Error {}

export type ProviderStatus = 'available' | 'missing_key' | 'failing';
export interface FoodHealth {
  usda: ProviderStatus;
  openFoodFacts: Exclude<ProviderStatus, 'missing_key'>;
  nutrition: 'available' | 'missing';
}

const UA = 'FuelNutritionTracker/0.1';
const OFF_FIELDS = 'code,product_name,brands,nutriments,serving_size,serving_quantity,serving_quantity_unit,quantity,product_quantity,product_quantity_unit';

export function createFoodService(deps: FoodsDeps) {
  const now = deps.now ?? Date.now;
  const ttl = deps.cacheMs ?? 10 * 60_000;
  const nutrition = deps.nutrition;
  const cache = new Map<string, { at: number; value: unknown }>();

  /** Remembers complete answers only, so a database that was down for a moment is asked again next time. */
  async function cached<T>(key: string, load: () => Promise<T>, complete: (value: T) => boolean = () => true): Promise<T> {
    const hit = cache.get(key);
    if (hit && now() - hit.at < ttl) return hit.value as T;
    const value = await load();
    if (!complete(value)) return value;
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

  async function providerAvailable(url: string, field: 'foods' | 'products'): Promise<boolean> {
    try {
      const res = await deps.fetch(url, {
        headers: { 'User-Agent': UA, Accept: 'application/json' },
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) return false;
      const body = await res.json() as Record<string, unknown> | null;
      return Array.isArray(body?.[field]);
    } catch {
      return false;
    }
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
    /** A live check of each upstream, with a distinct status when no USDA key is configured. */
    async health(): Promise<FoodHealth> {
      const usdaUrl = `https://api.nal.usda.gov/fdc/v1/foods/search?api_key=${encodeURIComponent(deps.usdaKey ?? '')}&query=banana&pageSize=1`;
      const offUrl = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=banana&search_simple=1&action=process&json=1&page_size=1&fields=code`;
      const [usdaAvailable, openFoodFactsAvailable] = await Promise.all([
        deps.usdaKey ? providerAvailable(usdaUrl, 'foods') : Promise.resolve(false),
        providerAvailable(offUrl, 'products'),
      ]);
      return {
        usda: !deps.usdaKey ? 'missing_key' : usdaAvailable ? 'available' : 'failing',
        openFoodFacts: openFoodFactsAvailable ? 'available' : 'failing',
        nutrition: nutrition ? 'available' : 'missing',
      };
    },
    /** USDA reference foods, USDA branded foods and Open Food Facts, without repeats, best match first (see rank.ts). */
    async search(query: string): Promise<{ foods: Food[]; partial: boolean }> {
      const q = query.trim().slice(0, 100);
      return cached(`s:${q.toLowerCase()}`, async () => {
        // Two USDA calls so everyday reference foods (including prepared dishes from the FNDDS survey) are not crowded out by the much larger branded list.
        const usdaUrl = (types: string, size: number) =>
          `https://api.nal.usda.gov/fdc/v1/foods/search?api_key=${encodeURIComponent(deps.usdaKey ?? '')}&query=${encodeURIComponent(q)}&pageSize=${size}&dataType=${types}`;
        const offUrl = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=10&fields=${OFF_FIELDS}`;
        const none = Promise.resolve({ value: [] as Food[], failed: false });
        const local = nutrition
          ? soft(Promise.resolve().then(() => nutrition.search(q, 25)), [] as Food[])
          : none;
        const [ref, branded, o, localFoods] = await Promise.all([
          deps.usdaKey ? soft(getJson(usdaUrl('Foundation,SR%20Legacy,Survey%20(FNDDS)', 25)).then(parseUsdaSearch), [] as Food[]) : none,
          deps.usdaKey ? soft(getJson(usdaUrl('Branded', 25)).then(parseUsdaSearch), [] as Food[]) : none,
          soft(getJson(offUrl).then(parseOffSearch), [] as Food[]),
          local,
        ]);
        const u = { value: [...ref.value, ...branded.value], failed: ref.failed || branded.failed };
        const foods = mergeDuplicates([...localFoods.value, ...u.value, ...o.value].map(keepForSearch).filter((f): f is Food => f !== null));
        return { foods: rankSearch(q, foods), partial: u.failed || o.failed || localFoods.failed };
      }, (r) => !r.partial);
    },

    /**
     * Suggestions while someone is typing: the local USDA catalog only. Open Food Facts blocks search-as-you-type
     * (10 searches a minute), and USDA counts every request against the key.
     */
    suggest(query: string): Food[] {
      const q = query.trim().slice(0, 100);
      try {
        return rankSearch(q, mergeDuplicates((nutrition?.search(q, 25) ?? []).map(keepForSearch).filter((f): f is Food => f !== null))).slice(0, 10);
      } catch {
        return [];
      }
    },

    /** Household portions for a USDA food ("1 medium", "1 cup"). From the local catalog when it has them, otherwise from USDA. Empty when neither does. */
    async portions(fdcId: string): Promise<Serving[]> {
      if (!/^\d{1,9}$/.test(fdcId)) return [];
      const local = await soft(Promise.resolve().then(() => nutrition?.portions?.(Number(fdcId)) ?? []), [] as Serving[]);
      if (local.value.length > 0 || !deps.usdaKey) return local.value;
      return cached(`p:${fdcId}`, async () => {
        const r = await soft(getJson(`https://api.nal.usda.gov/fdc/v1/food/${fdcId}?api_key=${encodeURIComponent(deps.usdaKey ?? '')}`).then(parseUsdaPortions), [] as Serving[]);
        if (r.failed) throw new Error('portions unavailable');
        return r.value;
      }).catch(() => []);
    },

    /** Packaged product by barcode, from Open Food Facts and USDA branded foods; when both know it, the fuller record fills the other's gaps. Null when neither knows it; throws UpstreamError when nothing was found but a database did not answer. */
    async barcode(code: string): Promise<Food | null> {
      const r = await cached(`b:${code}`, async () => {
        const stripped = code.replace(/^0+/, '');
        const [off, usda] = await Promise.all([
          soft(getJson(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=${OFF_FIELDS}`).then(parseOffBarcode), null as Food | null),
          deps.usdaKey
            ? soft(getJson(`https://api.nal.usda.gov/fdc/v1/foods/search?api_key=${encodeURIComponent(deps.usdaKey)}&query=${encodeURIComponent(code)}&dataType=Branded&pageSize=5`).then(parseUsdaSearch), [] as Food[])
            : Promise.resolve({ value: [] as Food[], failed: false }),
        ]);
        const hit = usda.value.find((f) => f.barcode?.replace(/^0+/, '') === stripped);
        const found = [off.value, hit ?? null].filter((f): f is Food => f !== null).map(keepForBarcode).filter((f): f is Food => f !== null);
        return { food: found.length === 0 ? null : mergeDuplicates(found)[0]!, partial: off.failed || usda.failed };
      }, (v) => !v.partial);
      if (!r.food && r.partial) throw new UpstreamError('A food database did not answer.');
      return r.food;
    },
  };
}

export type FoodService = ReturnType<typeof createFoodService>;
