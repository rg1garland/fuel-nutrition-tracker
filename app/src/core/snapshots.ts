import { NUTRIENTS } from './nutrients';
import type { Food, FoodSnapshot, LogEntry } from './types';

export type Snapshots = Record<string, FoodSnapshot>;

/** The part of a food that a logged day depends on. */
export function snapshotOf(food: Pick<Food, 'name' | 'brand' | 'per100g' | 'basis'>): FoodSnapshot {
  return { name: food.name, ...(food.brand ? { brand: food.brand } : {}), per100g: { ...food.per100g }, ...(food.basis ? { basis: food.basis } : {}) };
}

/** 53-bit string hash (cyrb53). Not for security; it only has to give the same content the same id on every device. */
function hash(text: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

/** The same name and numbers always give the same id, so many entries share one snapshot. */
export function snapshotId(s: FoodSnapshot): string {
  const values = NUTRIENTS.flatMap((n) => (s.per100g[n.key] === undefined ? [] : [[n.key, s.per100g[n.key]]]));
  return hash(JSON.stringify([s.name, s.brand ?? '', values, ...(s.basis ? [s.basis] : [])]));
}

/** Gives entries logged before snapshots existed the numbers their food has now. Entries that have one, or whose food is gone, are left as they are. */
export function freezeEntries(entries: LogEntry[], foods: Record<string, Food>, snapshots: Snapshots = {}): { entries: LogEntry[]; foodSnapshots: Snapshots } {
  const foodSnapshots = { ...snapshots };
  const ids = new Map<string, string>();
  const frozen = entries.map((e) => {
    const food = foods[e.foodId];
    if (e.snapshotId || !food) return e;
    let id = ids.get(food.id);
    if (!id) {
      const s = snapshotOf(food);
      id = snapshotId(s);
      foodSnapshots[id] ??= s;
      ids.set(food.id, id);
    }
    return { ...e, snapshotId: id };
  });
  return { entries: frozen, foodSnapshots };
}

/** Drops snapshots no entry uses any more. */
export function pruneSnapshots(entries: LogEntry[], snapshots: Snapshots): Snapshots {
  const used = new Set(entries.map((e) => e.snapshotId));
  return Object.fromEntries(Object.entries(snapshots).filter(([id]) => used.has(id)));
}
