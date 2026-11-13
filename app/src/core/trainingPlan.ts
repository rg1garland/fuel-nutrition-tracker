import { addDays } from './calc';
import type { Workout } from './workouts';

export type Intensity = 'easy' | 'moderate' | 'hard';
export const INTENSITIES: Intensity[] = ['easy', 'moderate', 'hard'];
export const SPORTS = ['Running', 'Cycling', 'Walking', 'Swimming', 'Strength', 'Workout'] as const;
/** Monday is 0, Sunday is 6. */
export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

/** One recurring weekly session. */
export interface PlannedSession {
  id: string;
  weekday: number;
  sport: string;
  durationMin: number;
  intensity: Intensity;
}

/** Rough energy cost per kg of body weight per hour. Planning estimates only, not measurements. */
const MET: Record<Intensity, number> = { easy: 5, moderate: 8, hard: 11 };
export const DEFAULT_WEIGHT_KG = 70;
export const MAX_SESSION_MIN = 600;
export const MAX_SESSIONS = 21;

export function weekdayOf(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return (new Date(y, m - 1, d).getDay() + 6) % 7;
}

export function plannedKcal(s: PlannedSession, weightKg: number = DEFAULT_WEIGHT_KG): number {
  return Math.round((MET[s.intensity] * weightKg * (s.durationMin / 60)) / 10) * 10;
}

export function isValidSession(s: Partial<PlannedSession>): s is PlannedSession {
  return (
    typeof s.id === 'string' && s.id.length > 0 &&
    Number.isInteger(s.weekday) && s.weekday! >= 0 && s.weekday! <= 6 &&
    typeof s.sport === 'string' && s.sport.length > 0 && s.sport.length <= 30 &&
    typeof s.durationMin === 'number' && s.durationMin >= 5 && s.durationMin <= MAX_SESSION_MIN &&
    INTENSITIES.includes(s.intensity as Intensity)
  );
}

export const sessionsForDate = (plan: PlannedSession[], date: string) => plan.filter((s) => s.weekday === weekdayOf(date));

export type DayStatus = 'rest' | 'upcoming' | 'done' | 'partial' | 'missed' | 'extra';

export interface DayComparison {
  date: string;
  status: DayStatus;
  planned: PlannedSession[];
  plannedMin: number;
  plannedKcal: number;
  actualMin: number;
  actualKcal: number;
  /** Actual minus planned. Negative means less than planned. */
  diffMin: number;
}

/** Planned versus what was actually imported for one date. `today` decides whether a day is still ahead. */
export function compareDay(date: string, plan: PlannedSession[], workouts: Workout[], today: string, weightKg?: number): DayComparison {
  const planned = sessionsForDate(plan, date);
  const plannedMin = planned.reduce((a, s) => a + s.durationMin, 0);
  const plannedK = planned.reduce((a, s) => a + plannedKcal(s, weightKg), 0);
  const day = workouts.filter((w) => w.date === date);
  const actualMin = Math.round(day.reduce((a, w) => a + w.durationSec, 0) / 60);
  const actualKcal = day.reduce((a, w) => a + (w.calories ?? 0), 0);
  let status: DayStatus;
  if (plannedMin === 0) status = actualMin > 0 ? 'extra' : 'rest';
  else if (actualMin >= plannedMin * 0.9) status = 'done';
  else if (actualMin > 0) status = 'partial';
  else status = date >= today ? 'upcoming' : 'missed';
  return { date, status, planned, plannedMin, plannedKcal: plannedK, actualMin, actualKcal, diffMin: actualMin - plannedMin };
}

/** Monday to Sunday of the week containing `date`. */
export function weekDates(date: string): string[] {
  const start = addDays(date, -weekdayOf(date));
  return Array.from({ length: 7 }, (_, n) => addDays(start, n));
}

export interface WeekSummary {
  days: DayComparison[];
  plannedMin: number;
  actualMin: number;
  sessionsPlanned: number;
  sessionsDone: number;
}

export function summarizeWeek(date: string, plan: PlannedSession[], workouts: Workout[], today: string, weightKg?: number): WeekSummary {
  const days = weekDates(date).map((d) => compareDay(d, plan, workouts, today, weightKg));
  return {
    days,
    plannedMin: days.reduce((a, d) => a + d.plannedMin, 0),
    actualMin: days.reduce((a, d) => a + d.actualMin, 0),
    sessionsPlanned: days.filter((d) => d.plannedMin > 0).length,
    sessionsDone: days.filter((d) => d.status === 'done').length,
  };
}

/**
 * Calories to count as training for a day's goal. Real workouts win. Until one is imported, a planned
 * session that is still ahead (today or later) uses its estimate, so the goal is known in the morning.
 */
export function trainingKcalForGoal(date: string, plan: PlannedSession[], workouts: Workout[], today: string, weightKg?: number): number {
  const actual = workouts.filter((w) => w.date === date).reduce((a, w) => a + (w.calories ?? 0), 0);
  if (actual > 0) return actual;
  if (workouts.some((w) => w.date === date)) return 0; // something was done but without a calorie figure
  return date >= today ? sessionsForDate(plan, date).reduce((a, s) => a + plannedKcal(s, weightKg), 0) : 0;
}

/** Fixed wording, no AI. Wellness only. */
export function explainDay(c: DayComparison, nextDay?: DayComparison): string {
  switch (c.status) {
    case 'rest':
      return nextDay && nextDay.plannedMin > 0 ? `Rest day. ${nextDay.planned[0].sport} is planned tomorrow.` : 'Rest day. Recovery is part of training.';
    case 'upcoming':
      return `Planned: ${c.planned.map((s) => `${s.sport} ${s.durationMin} min (${s.intensity})`).join(', ')}.`;
    case 'done':
      return c.diffMin >= 10 ? `Done, and ${c.diffMin} min longer than planned.` : 'Done as planned.';
    case 'partial':
      return `${-c.diffMin} min short of the ${c.plannedMin} min planned. That is fine. Pick it up at the next session.`;
    case 'missed':
      return `Not done: ${c.plannedMin} min was planned. Nothing to make up. Carry on with the next session.`;
    case 'extra':
      return `Unplanned training: ${c.actualMin} min.`;
  }
}
