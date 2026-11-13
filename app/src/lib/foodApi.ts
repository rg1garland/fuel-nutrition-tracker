import type { Food } from '../core/types';
import { API_URL } from './config';

export class FoodApiError extends Error {}

async function get<T>(path: string): Promise<{ status: number; body: T | null }> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, { signal: AbortSignal.timeout(12000) });
  } catch {
    throw new FoodApiError("Can't reach the food database. Check your connection and try again.");
  }
  if (res.status === 404) return { status: 404, body: null };
  if (!res.ok) throw new FoodApiError('The food database had a problem. Try again in a moment.');
  return { status: res.status, body: (await res.json()) as T };
}

export async function searchFoods(query: string): Promise<{ foods: Food[]; partial: boolean }> {
  const { body } = await get<{ foods: Food[]; partial: boolean }>(`/api/foods/search?q=${encodeURIComponent(query.trim())}`);
  return body ?? { foods: [], partial: false };
}

/** Null when no database knows the barcode. */
export async function lookupBarcode(code: string): Promise<Food | null> {
  const { body } = await get<{ food: Food }>(`/api/foods/barcode/${encodeURIComponent(code.trim())}`);
  return body?.food ?? null;
}
