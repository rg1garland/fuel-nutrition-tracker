import { Platform } from 'react-native';
import type { Food } from '../core/types';
import { API_URL } from './config';

export class FoodApiError extends Error {}

/** The server address without http://, for messages. */
export const serverHost = () => API_URL.replace(/^https?:\/\//, '').replace(/\/$/, '');

/** On a phone, "localhost" is the phone itself, so a build that was never told the computer's address can't reach anything. */
const pointsAtPhone = () => Platform.OS !== 'web' && /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(API_URL);

function unreachableMessage(): string {
  if (pointsAtPhone()) {
    return "This app is looking for the food server on the phone itself. Restart Expo with EXPO_PUBLIC_API_URL set to your computer's address, for example http://192.168.1.20:8787.";
  }
  return `Can't reach the food database at ${serverHost()}. Check that the server is running and that your phone is on the same Wi-Fi.`;
}

/** Asks the server if it is there. Used by the "Check connection" button. */
export async function checkConnection(): Promise<{ ok: true; usda: boolean } | { ok: false; message: string }> {
  if (pointsAtPhone()) return { ok: false, message: unreachableMessage() };
  try {
    const res = await fetch(`${API_URL}/health`, { signal: AbortSignal.timeout(6000) });
    if (!res.ok) return { ok: false, message: `The server at ${serverHost()} answered with an error (${res.status}).` };
    const body = (await res.json()) as { usda?: boolean };
    return { ok: true, usda: body.usda === true };
  } catch {
    return { ok: false, message: unreachableMessage() };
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

/** Null when no database knows the barcode. */
export async function lookupBarcode(code: string): Promise<Food | null> {
  const { body } = await get<{ food: Food }>(`/api/foods/barcode/${encodeURIComponent(code.trim())}`);
  return body?.food ?? null;
}
