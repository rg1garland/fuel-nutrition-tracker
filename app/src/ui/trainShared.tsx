import { addDays, dateKey } from '../core/calc';
import { can } from '../core/plans';
import { usePlan } from '../lib/plan';
import { WEEKDAYS, weekdayOf } from '../core/trainingPlan';
import { Muted } from './components';

/** "Today", "Tomorrow", or "Fri 14". */
export function dayLabel(date: string, today: string): string {
  if (date === today) return 'Today';
  if (date === addDays(today, 1)) return 'Tomorrow';
  return `${WEEKDAYS[weekdayOf(date)]} ${Number(date.slice(8))}`;
}

export const todayKey = () => dateKey(new Date());

export function usePro() {
  return can(usePlan(), 'trainingImport');
}

export function ProTeaser() {
  return <Muted>Importing .fit or .tcx files from a watch or app is part of Pro and Athlete. You can still log workouts by hand.</Muted>;
}
