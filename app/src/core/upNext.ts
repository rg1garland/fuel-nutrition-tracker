import { addDays } from './calc';
import { nextRace, phaseFor, type Phase, type Race } from './races';
import { compareDay, plannedKcal, sessionsForDate, weekDates, type PlannedSession } from './trainingPlan';
import type { Workout } from './workouts';

export interface UpcomingSession {
  date: string;
  session: PlannedSession;
  /** Planned minutes after the race phase is applied. */
  minutes: number;
  kcal: number;
}

export interface UpNext {
  race: Race | null;
  phase: Phase | null;
  daysToRace: number | null;
  upcoming: UpcomingSession[];
  /** Minutes planned for this week after the race phase is applied. */
  weekTargetMin: number;
  weekDoneMin: number;
}

const roundMin = (n: number) => Math.max(5, Math.round(n / 5) * 5);

/**
 * The rest of this week's sessions, with minutes scaled to the race phase (taper, race week, recovery),
 * and the next sessions that follow. Days before the race date run through to the race.
 */
export function upNext(plan: PlannedSession[], races: Race[], workouts: Workout[], today: string, weightKg?: number): UpNext {
  const race = nextRace(races, today);
  const phase = race ? phaseFor(today, race.date) : null;
  const days = weekDates(today);
  const upcoming: UpcomingSession[] = [];
  let target = 0;
  let done = 0;
  for (const d of days) {
    const c = compareDay(d, plan, workouts, today, weightKg);
    const dayPhaseFactor = race ? phaseFor(d, race.date).volume : 1;
    target += Math.round(c.plannedMin * (race ? dayPhaseFactor : 1));
    done += c.actualMin;
  }
  for (let n = 0; n < 14 && upcoming.length < 4; n++) {
    const d = addDays(today, n);
    const dayFactor = race ? phaseFor(d, race.date).volume : 1;
    const dayDone = compareDay(d, plan, workouts, today, weightKg).status === 'done';
    if (n === 0 && dayDone) continue;
    for (const s of sessionsForDate(plan, d)) {
      if (dayFactor === 0) continue; // race day itself
      const minutes = roundMin(s.durationMin * dayFactor);
      upcoming.push({ date: d, session: s, minutes, kcal: plannedKcal({ ...s, durationMin: minutes }, weightKg) });
    }
  }
  return { race, phase, daysToRace: race ? phaseFor(today, race.date).daysOut : null, upcoming: upcoming.slice(0, 3), weekTargetMin: target, weekDoneMin: done };
}
