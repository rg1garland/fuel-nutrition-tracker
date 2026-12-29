/** Lower-case words of a name or a search, without punctuation. */
export const tokens = (s: string): string[] => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/**
 * One key for the singular and plural of a food word, so "apples" matches "apple" and "berries" matches "berry".
 * It is only for comparing: "pie" and "pies" both become "py".
 */
export function singular(word: string): string {
  const w = word.toLowerCase();
  if (w.length < 3) return w;
  if (/ies?$/.test(w)) return w.replace(/ies?$/, 'y');
  if (/(ss|x|z|ch|sh|o)es$/.test(w)) return w.slice(0, -2);
  if (/(ss|us|is)$/.test(w)) return w;
  return w.replace(/s$/, '');
}

/** The spellings to look for in an index that only matches from the start of a word. */
export function spellings(word: string): string[] {
  const w = word.toLowerCase();
  const out = new Set([w]);
  if (/[^aeiou]ies$/.test(w)) out.add(w.slice(0, -1)).add(`${w.slice(0, -3)}y`);
  else if (/[^aeiou]y$/.test(w)) out.add(`${w.slice(0, -1)}ies`);
  else out.add(singular(w));
  return [...out];
}

const SIZES = new Set(['small', 'medium', 'large', 'jumbo']);

/** Search words without a size ("large egg" is a search for egg; the size is a serving, not a different food). */
export function searchWords(query: string): string[] {
  const all = tokens(query);
  const kept = all.filter((w, i) => !SIZES.has(w) && !(w === 'extra' && SIZES.has(all[i + 1] ?? '')));
  return kept.length > 0 ? kept : all;
}

/** Words that describe the everyday form of a food, so they do not make it a less likely match. */
const PLAIN = new Set(['raw', 'fresh', 'whole', 'cooked', 'nfs', 'ns', 'as', 'to', 'with', 'plain', 'boneless', 'skinless', 'meat', 'only', 'grade', 'a', 'and', 'or', 'of', 'all', 'types', 'varieties', 'commercial', 'includes', 'small', 'medium', 'large']);
/** USDA names often start with the family: "Fish, salmon, raw", "Nuts, almonds". */
const FAMILY = new Set(['fish', 'crustacean', 'mollusk', 'nut', 'seed', 'spice', 'cheese', 'bean', 'beverage', 'vegetable', 'fruit'].map(singular));

/**
 * How far a food is from the plain thing a person searched for; lower is closer. "Egg, whole, raw, fresh" is nearer
 * to "egg" than "Bread, egg" is. The part before the first comma is the food itself in USDA names.
 */
export function distance(name: string, query: string[]): number {
  const q = new Set(query.map(singular));
  const parts = name.replace(/\([^)]*\)/g, ' ').replace(/\b(with|and) skin\b/gi, ' ').split(',').map((p) => tokens(p).map(singular)).filter((p) => p.length > 0);
  if (parts.length > 1 && parts[0]!.length === 1 && FAMILY.has(parts[0]![0]!) && !q.has(parts[0]![0]!)) parts.shift();
  const head = parts[0] ?? [];
  const tier = head.length > 0 && head.every((w) => q.has(w)) ? 0 : head.length > 0 && q.has(head[0]!) ? 1 : 2;
  const extra = parts.flat().filter((w) => !q.has(w) && !PLAIN.has(w)).length;
  return tier * 100 + Math.min(extra, 99);
}
