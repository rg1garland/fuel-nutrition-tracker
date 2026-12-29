import { addDays } from './calc';
import { compareDay, weekDates, type DayComparison, type PlannedSession } from './trainingPlan';
import type { Workout } from './workouts';

export interface BoardDay extends DayComparison {
  workouts: Workout[];
}

const DAY_MS = 86_400_000;
const KEY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Whole days from one calendar date to another (negative if the second is earlier). */
export function daysBetween(from: string, to: string): number {
  const [a, b] = [from, to].map((k) => {
    const [y, m, d] = k.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  });
  return Math.round((b - a) / DAY_MS);
}

export function isRealDate(key: string): boolean {
  const m = KEY.exec(key);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const t = new Date(Date.UTC(y, mo - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d;
}

/**
 * The same workout on another day. The start time moves by the same number of days so the time of day
 * stays put and the recovery estimate follows the new day. The id stays, so importing the file again
 * is still skipped.
 */
export function moveWorkout(w: Workout, newDate: string): Workout {
  if (!isRealDate(newDate) || newDate === w.date) return w;
  return { ...w, date: newDate, startedAt: w.startedAt + daysBetween(w.date, newDate) * DAY_MS };
}

/** Monday to Sunday of the week containing `anchor`, with planned versus done and the day's workouts. */
export function weekBoard(anchor: string, plan: PlannedSession[], workouts: Workout[], today: string, weightKg?: number): BoardDay[] {
  return weekDates(anchor).map((date) => ({
    ...compareDay(date, plan, workouts, today, weightKg),
    workouts: workouts.filter((w) => w.date === date).sort((a, b) => a.startedAt - b.startedAt),
  }));
}

export const shiftWeek = (anchor: string, weeks: number) => addDays(anchor, weeks * 7);
