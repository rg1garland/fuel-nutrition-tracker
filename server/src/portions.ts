import type { Serving } from './types.js';

interface UsdaPortion {
  amount?: number;
  gramWeight?: number;
  modifier?: string;
  portionDescription?: string;
  measureUnit?: { name?: string };
}

const SKIP_TEXT = /^(quantity not specified|undetermined)$/i;

const trim = (n: number) => String(Math.round(n * 100) / 100);

/** "1 cup, chopped", "1 medium", "3 oz": the words a person would use for a portion, from one USDA portion record. */
function portionText(p: UsdaPortion): string | null {
  const desc = p.portionDescription?.trim();
  if (desc && !SKIP_TEXT.test(desc)) return desc;
  const unit = p.measureUnit?.name?.trim();
  const unitText = unit && !SKIP_TEXT.test(unit) ? unit : '';
  // Foundation foods use bare numeric codes as modifiers; those mean nothing to a person.
  const mod = p.modifier?.trim();
  const modText = mod && !/^\d+$/.test(mod) && !SKIP_TEXT.test(mod) ? mod : '';
  const text = [unitText, modText].filter(Boolean).join(', ');
  if (!text) return null;
  const amount = typeof p.amount === 'number' && p.amount > 0 ? p.amount : 1;
  return `${trim(amount)} ${text}`;
}

/** Household portions ("1 medium", "1 cup") from a USDA food detail response, as servings. At most 8, without repeats. */
export function parseUsdaPortions(body: unknown): Serving[] {
  const list = (body as { foodPortions?: UsdaPortion[] } | null)?.foodPortions;
  if (!Array.isArray(list)) return [];
  const out: Serving[] = [];
  const seen = new Set<string>();
  for (const p of list) {
    const g = p.gramWeight;
    if (typeof g !== 'number' || !Number.isFinite(g) || g <= 0 || g > 5000) continue;
    const text = portionText(p);
    if (!text) continue;
    const label = `${text} (${Math.round(g)} g)`;
    if (seen.has(label.toLowerCase())) continue;
    seen.add(label.toLowerCase());
    out.push({ label, grams: g });
    if (out.length === 8) break;
  }
  return out;
}
