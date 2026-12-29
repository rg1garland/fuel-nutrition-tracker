import type { LoggedServing, Serving } from './types';

/** "large", "cup, sliced": the serving's name without its weight and a leading 1. */
const bare = (label: string) => label.replace(/\s*\(\d+(?:[.,]\d+)?\s*(?:g|ml)\)\s*$/i, '').replace(/^1\s+/, '').trim();
const COUNTED = /^(serving|cup|slice|piece|egg|bar|container|package|tablespoon|teaspoon|cookie|cracker|patty|fillet)\b/i;

const amount = (n: number) => String(Math.round(n * 100) / 100);

/** What a person would say they ate: "2 large", "1.5 cups, sliced", "2 × 10 grapes". */
export function servingAmount(s: LoggedServing): string {
  const name = bare(s.label);
  if (/^\d/.test(name)) return s.count === 1 ? name : `${amount(s.count)} × ${name}`;
  return `${amount(s.count)} ${s.count > 1 ? name.replace(COUNTED, (w) => (/y$/i.test(w) ? `${w.slice(0, -1)}ies` : `${w}s`)) : name}`;
}

/** The plain 100 g or 100 ml row is a weight, not something a person counts. */
export const isWeight = (s: Serving) => /^\d+\s*(g|ml)$/i.test(s.label);

export const servingGrams = (s: Serving, count: number) => Math.round(s.grams * count * 100) / 100;

/** The next count for the minus and plus buttons: whole steps, with a half below one. */
export const stepCount = (count: number, dir: 1 | -1): number => (dir > 0 ? (count < 1 ? 1 : count + 1) : count > 1 ? Math.max(count - 1, 0.5) : 0.5);
