export interface Race {
  id: string;
  name: string;
  /** YYYY-MM-DD */
  date: string;
  sport: string;
  /** Expected finish time in minutes. Optional. Used for fueling advice and as the person's own goal. */
  goalMin?: number;
}

export const MAX_RACES = 20;

export function isValidDateKey(s: unknown): s is string {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function isValidRace(r: Partial<Race>): r is Race {
  return (
    typeof r.id === 'string' && r.id.length > 0 &&
    typeof r.name === 'string' && r.name.trim().length > 0 && r.name.length <= 60 &&
    isValidDateKey(r.date) &&
    typeof r.sport === 'string' && r.sport.length > 0 && r.sport.length <= 30 &&
    (r.goalMin === undefined || (typeof r.goalMin === 'number' && r.goalMin >= 5 && r.goalMin <= 5000))
  );
}

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export function daysBetween(from: string, to: string): number {
  const f = from.split('-').map(Number);
  const t = to.split('-').map(Number);
  return Math.round((Date.UTC(t[0], t[1] - 1, t[2]) - Date.UTC(f[0], f[1] - 1, f[2])) / 86400000);
}

export type PhaseName = 'base' | 'build' | 'peak' | 'taper' | 'raceWeek' | 'raceDay' | 'recovery';

export interface Phase {
  name: PhaseName;
  label: string;
  /** Share of normal weekly training volume suggested in this phase. */
  volume: number;
  daysOut: number;
  advice: string;
}

/**
 * A generic block structure by days to the race. Real tapers depend on the event (a 5K and a marathon differ),
 * so this is a starting point to adjust, not a coach's plan.
 */
export function phaseFor(today: string, raceDate: string): Phase {
  const d = daysBetween(today, raceDate);
  if (d < -7) return { name: 'base', label: 'No race ahead', volume: 1, daysOut: d, advice: '' };
  if (d < 0) return { name: 'recovery', label: 'Recovery week', volume: 0.5, daysOut: d, advice: 'Keep it easy after the race. Let energy come back before building again.' };
  if (d === 0) return { name: 'raceDay', label: 'Race day', volume: 0, daysOut: d, advice: 'Eat what you practiced. Nothing new today.' };
  if (d <= 7) return { name: 'raceWeek', label: 'Race week', volume: 0.5, daysOut: d, advice: 'Short, easy sessions to stay loose. Sleep, and keep food familiar.' };
  if (d <= 14) return { name: 'taper', label: 'Taper', volume: 0.75, daysOut: d, advice: 'Volume drops, so freshness can build. Keep a little intensity.' };
  if (d <= 42) return { name: 'peak', label: 'Peak', volume: 1, daysOut: d, advice: 'Your biggest training weeks. Protect sleep and recovery.' };
  if (d <= 84) return { name: 'build', label: 'Build', volume: 1, daysOut: d, advice: 'Add volume gradually, no more than about 10% a week.' };
  return { name: 'base', label: 'Base', volume: 0.9, daysOut: d, advice: 'Build an easy, consistent habit before the race block starts.' };
}

/** The soonest race that is today or later, or one within the last 7 days (recovery). */
export function nextRace(races: Race[], today: string): Race | null {
  const eligible = races.filter((r) => daysBetween(today, r.date) >= -7);
  eligible.sort((a, b) => a.date.localeCompare(b.date));
  // Prefer an upcoming race; fall back to a just-finished one.
  return eligible.find((r) => r.date >= today) ?? eligible[eligible.length - 1] ?? null;
}
