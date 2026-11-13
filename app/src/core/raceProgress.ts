import { addDays } from './calc';
import { daysBetween, type Race } from './races';
import { compareDay, type PlannedSession } from './trainingPlan';
import type { Workout } from './workouts';

export interface TrainingSummary {
  days: number;
  plannedMin: number;
  actualMin: number;
  /** Actual over planned minutes on days that are over, capped at 1. Null when nothing was planned. */
  consistency: number | null;
  workouts: number;
  longestMin: number;
  weeklyAvgMin: number;
}

/** The last `days` days against the plan (today is not scored, since it is not over), and the workouts done in that time including today. */
export function trainingSummary(plan: PlannedSession[], workouts: Workout[], today: string, days = 28, weightKg?: number): TrainingSummary {
  let planned = 0;
  let actual = 0;
  // Only count days from the first imported workout, so a new plan is not marked down for time before tracking began.
  const first = workouts.reduce<string | null>((a, w) => (a === null || w.date < a ? w.date : a), null);
  for (let n = 1; n <= days; n++) {
    const date = addDays(today, -n);
    if (first === null || date < first) continue;
    const c = compareDay(date, plan, workouts, today, weightKg);
    planned += c.plannedMin;
    actual += c.actualMin;
  }
  const from = addDays(today, -days);
  const recent = workouts.filter((w) => w.date >= from && w.date <= today);
  const consistency = planned > 0 ? Math.min(1, actual / planned) : null;
  return {
    days,
    plannedMin: planned,
    actualMin: actual,
    consistency,
    workouts: recent.length,
    longestMin: Math.round(Math.max(0, ...recent.map((w) => w.durationSec / 60))),
    weeklyAvgMin: Math.round((recent.reduce((a, w) => a + w.durationSec, 0) / 60) / (days / 7)),
  };
}

export interface RaceGoalLine {
  tone: 'good' | 'note' | 'info';
  text: string;
}

/** Plain-language progress toward a race: how steady the training has been and how the longest session compares. */
export function raceGoalLines(race: Race, summary: TrainingSummary, today: string): RaceGoalLine[] {
  const lines: RaceGoalLine[] = [];
  if (daysBetween(today, race.date) < 0) return lines;
  if (summary.workouts === 0) {
    lines.push({ tone: 'info', text: `No workouts imported in the last ${summary.days} days yet, so there is no progress to show.` });
    return lines;
  }
  if (summary.consistency === null) {
    lines.push({ tone: 'info', text: 'Add sessions to your weekly plan to track how steady your training is.' });
  } else {
    const pct = Math.round(summary.consistency * 100);
    lines.push({ tone: pct >= 80 ? 'good' : 'note', text: `You did ${pct}% of the planned training minutes over the last ${summary.days} days.` });
  }
  if (race.goalMin) {
    const ratio = summary.longestMin / race.goalMin;
    const pct = Math.round(ratio * 100);
    lines.push(
      race.goalMin >= 75
        ? { tone: ratio >= 0.6 ? 'good' : 'note', text: `Your longest recent session was ${summary.longestMin} min, ${pct}% of your ${race.goalMin} min goal time.` }
        : { tone: 'info', text: `Your longest recent session was ${summary.longestMin} min. Your goal time is ${race.goalMin} min.` },
    );
  } else {
    lines.push({ tone: 'info', text: `Your longest recent session was ${summary.longestMin} min. Add a goal time to compare it with the race.` });
  }
  lines.push({ tone: 'info', text: `You average about ${summary.weeklyAvgMin} min of training a week.` });
  return lines;
}
