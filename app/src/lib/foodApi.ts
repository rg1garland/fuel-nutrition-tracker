import { Platform } from 'react-native';
import type { Food, Serving } from '../core/types';
import { API_URL } from './config';

export class FoodApiError extends Error {}

/** The server address without http://, for messages. */
export const serverHost = () => API_URL.replace(/^https?:\/\//, '').replace(/\/$/, '');

/** On a phone, "localhost" is the phone itself, so a build that was never told the computer's address can't reach anything. */
const pointsAtPhone = () => Platform.OS !== 'web' && /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(API_URL);

type ProviderStatus = 'available' | 'missing_key' | 'failing';
export type ConnectionCheck =
  | { ok: true; usda: ProviderStatus; openFoodFacts: Exclude<ProviderStatus, 'missing_key'> }
  | { ok: false; issue: 'server-unreachable' | 'wrong-server'; message: string };

function unreachableMessage(): string {
  if (pointsAtPhone()) {
    return "Server unreachable: this app is looking for the food server on the phone itself. Restart Expo with EXPO_PUBLIC_API_URL set to your computer's address, for example http://192.168.1.20:8790.";
  }
  return `Server unreachable: can't reach the food database at ${serverHost()}. Check that the server is running and that your phone is on the same Wi-Fi.`;
}

/** Asks the server if it is there. Used by the "Check connection" button. */
export async function checkConnection(): Promise<ConnectionCheck> {
  if (pointsAtPhone()) return { ok: false, issue: 'server-unreachable', message: unreachableMessage() };
  try {
    const res = await fetch(`${API_URL}/health`, { signal: AbortSignal.timeout(6000) });
    if (!res.ok) {
      return { ok: false, issue: 'wrong-server', message: `Wrong server at ${serverHost()}: it does not provide Fuel's /health endpoint (HTTP ${res.status}).` };
    }
    let body: unknown;
    try {
      body = await res.json();
    } catch {
      return { ok: false, issue: 'wrong-server', message: `Wrong server at ${serverHost()}: it does not provide Fuel's /health endpoint.` };
    }
    const report = body as { service?: unknown; databases?: { usda?: unknown; openFoodFacts?: unknown } } | null;
    const validStatus = (v: unknown): v is ProviderStatus => v === 'available' || v === 'missing_key' || v === 'failing';
    if (
      report?.service !== 'fuel' ||
      !report.databases ||
      !validStatus(report.databases.usda) ||
      !validStatus(report.databases.openFoodFacts) ||
      report.databases.openFoodFacts === 'missing_key'
    ) {
      return { ok: false, issue: 'wrong-server', message: `Wrong server at ${serverHost()}: it does not provide Fuel's /health endpoint.` };
    }
    return { ok: true, usda: report.databases.usda, openFoodFacts: report.databases.openFoodFacts };
  } catch {
    return { ok: false, issue: 'server-unreachable', message: unreachableMessage() };
  }
}

async function get<T>(path: string): Promise<{ status: number; body: T | null }> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, { signal: AbortSignal.timeout(12000) });
  } catch {
    throw new FoodApiError(unreachableMessage());
  }
  if (res.status === 404) return { status: 404, body: null };
  if (!res.ok) throw new FoodApiError('The food database had a problem. Try again in a moment.');
  return { status: res.status, body: (await res.json()) as T };
}

export async function searchFoods(query: string): Promise<{ foods: Food[]; partial: boolean }> {
  const { body } = await get<{ foods: Food[]; partial: boolean }>(`/api/foods/search?q=${encodeURIComponent(query.trim())}`);
  return body ?? { foods: [], partial: false };
}

/** Everyday foods matching what has been typed so far, from the server's own catalog. Fast, and does not include packaged products. */
export async function suggestFoods(query: string): Promise<Food[]> {
  const { body } = await get<{ foods: Food[] }>(`/api/foods/search?quick=1&q=${encodeURIComponent(query.trim())}`);
  return body?.foods ?? [];
}

/** Null when no database knows the barcode. */
export async function lookupBarcode(code: string): Promise<Food | null> {
  const { body } = await get<{ food: Food }>(`/api/foods/barcode/${encodeURIComponent(code.trim())}`);
  return body?.food ?? null;
}

/** Household portions ("1 medium", "1 cup") for a USDA food id such as `usda:1105073`. Empty when there are none. */
export async function fetchPortions(foodId: string): Promise<Serving[]> {
  const m = /^usda:(\d+)$/.exec(foodId);
  if (!m) return [];
  const { body } = await get<{ servings: Serving[] }>(`/api/foods/usda/${m[1]}/portions`);
  return body?.servings ?? [];
}

export const REPORT_REASONS = [
  { id: 'calories', label: 'Calories look wrong' },
  { id: 'nutrients', label: 'Other nutrients look wrong' },
  { id: 'name_or_size', label: 'Name or serving size is wrong' },
  { id: 'duplicate', label: 'Listed twice' },
  { id: 'other', label: 'Something else' },
] as const;
export type ReportReasonId = (typeof REPORT_REASONS)[number]['id'];

/** Tells the server a food looks wrong. Sends the food id, the reason and an optional short note, and nothing about the person. */
export async function reportFood(foodId: string, reason: ReportReasonId, note: string): Promise<void> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api/foods/report`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ foodId, reason, note: note.trim().slice(0, 200) }), signal: AbortSignal.timeout(12000) });
  } catch {
    throw new FoodApiError(unreachableMessage());
  }
  if (res.status === 429) throw new FoodApiError('Too many reports from this connection. Try again later.');
  if (!res.ok) throw new FoodApiError('The report could not be sent. Try again in a moment.');
}
