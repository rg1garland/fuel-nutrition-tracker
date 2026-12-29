import { DatabaseSync } from 'node:sqlite';

export const REPORT_REASONS = ['calories', 'nutrients', 'name_or_size', 'duplicate', 'other'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export interface FoodReport {
  foodId: string;
  reason: ReportReason;
  note: string;
  at: number;
}

const ID = /^(usda|off):[A-Za-z0-9]{1,20}$/;

/**
 * "Report a problem" on a food. Stores only the food id, a reason, an optional short note and the time:
 * no account, device or address, so a report cannot be traced to a person. Kept in its own database file, apart from accounts.
 */
export class Reports {
  private db: DatabaseSync;

  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec('CREATE TABLE IF NOT EXISTS food_reports (id INTEGER PRIMARY KEY, food_id TEXT NOT NULL, reason TEXT NOT NULL, note TEXT NOT NULL, at INTEGER NOT NULL)');
  }

  /** Returns false when the report is not something we accept (custom foods are private and cannot be reported). */
  add(foodId: unknown, reason: unknown, note: unknown, at: number): boolean {
    if (typeof foodId !== 'string' || !ID.test(foodId)) return false;
    if (typeof reason !== 'string' || !(REPORT_REASONS as readonly string[]).includes(reason)) return false;
    const text = typeof note === 'string' ? note.replace(/\s+/g, ' ').trim().slice(0, 200) : '';
    this.db.prepare('INSERT INTO food_reports (food_id, reason, note, at) VALUES (?, ?, ?, ?)').run(foodId, reason, text, at);
    return true;
  }

  /** Foods with the most reports first, for whoever curates the data. */
  summary(limit = 50): { foodId: string; count: number; reasons: Record<string, number>; lastAt: number }[] {
    const rows = this.db.prepare('SELECT food_id AS foodId, reason, COUNT(*) AS n, MAX(at) AS lastAt FROM food_reports GROUP BY food_id, reason').all() as { foodId: string; reason: string; n: number; lastAt: number }[];
    const by = new Map<string, { foodId: string; count: number; reasons: Record<string, number>; lastAt: number }>();
    for (const r of rows) {
      const e = by.get(r.foodId) ?? { foodId: r.foodId, count: 0, reasons: {}, lastAt: 0 };
      e.count += r.n;
      e.reasons[r.reason] = r.n;
      e.lastAt = Math.max(e.lastAt, r.lastAt);
      by.set(r.foodId, e);
    }
    return [...by.values()].sort((a, b) => b.count - a.count || b.lastAt - a.lastAt).slice(0, limit);
  }

  list(foodId: string): FoodReport[] {
    return (this.db.prepare('SELECT food_id AS foodId, reason, note, at FROM food_reports WHERE food_id = ? ORDER BY at DESC').all(foodId) as unknown as FoodReport[]);
  }
}
