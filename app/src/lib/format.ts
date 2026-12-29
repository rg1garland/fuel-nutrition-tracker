import type { MealSlot } from '../core/types';

/** Whole numbers for large amounts, one decimal for small ones. A dash when the amount is not known, which is not the same as zero. */
export function fmt(n: number | undefined): string {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '—';
  if (n >= 100) return String(Math.round(n));
  if (n >= 10) return String(Math.round(n * 10) / 10);
  return String(Math.round(n * 100) / 100);
}

export function slotForHour(hour: number): MealSlot {
  if (hour < 10) return 'breakfast';
  if (hour < 15) return 'lunch';
  if (hour < 21) return 'dinner';
  return 'snack';
}

export const SLOT_LABEL: Record<MealSlot, string> = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snacks' };

/** What this device writes between whole and decimal parts. */
const LOCAL_DECIMAL = (1.5).toLocaleString().includes(',') ? ',' : '.';

/**
 * Parses what a person typed into a number, accepting a decimal comma. Empty or junk gives undefined.
 * "2,000" is two thousand where the decimal mark is a point, and two where it is a comma. A point is always a
 * decimal mark on its own, because the app fills fields in that way.
 */
export function parseNumber(text: string, decimal: ',' | '.' = LOCAL_DECIMAL): number | undefined {
  let t = text.trim();
  if (/^\d{1,3}(,\d{3})+\.\d*$/.test(t) || /^[1-9]\d{0,2}(,\d{3}){2,}$/.test(t) || (decimal === '.' && /^[1-9]\d{0,2},\d{3}$/.test(t))) t = t.replaceAll(',', '');
  else if (/^\d{1,3}(\.\d{3})+,\d*$/.test(t)) t = t.replaceAll('.', '');
  t = t.replace(',', '.');
  if (!t) return undefined;
  const n = Number(t);
  return Number.isFinite(n) ? n : undefined;
}

export function prettyDate(key: string, today: string): string {
  if (key === today) return 'Today';
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}
