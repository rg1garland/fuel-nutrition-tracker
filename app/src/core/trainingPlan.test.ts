import { describe, expect, it } from 'vitest';
import { compareDay, explainDay, isValidSession, plannedKcal, summarizeWeek, trainingKcalForGoal, weekDates, weekdayOf, type PlannedSession } from './trainingPlan';
import type { Workout } from './workouts';

// 2026-11-09 is a Monday.
const run = (weekday: number, min = 45, intensity: PlannedSession['intensity'] = 'easy'): PlannedSession => ({ id: `s${weekday}${min}`, weekday, sport: 'Running', durationMin: min, intensity });
const wo = (date: string, min: number, calories?: number): Workout => ({ id: `${date}${min}`, date, startedAt: 0, sport: 'Running', durationSec: min * 60, calories });

describe('weeks', () => {
  it('numbers weekdays from Monday and lists Monday to Sunday', () => {
    expect(weekdayOf('2026-11-09')).toBe(0);
    expect(weekdayOf('2026-11-15')).toBe(6);
    expect(weekDates('2026-11-12')[0]).toBe('2026-11-09');
    expect(weekDates('2026-11-15')[6]).toBe('2026-11-15');
  });
});

describe('planned energy', () => {
  it('scales with weight, time and intensity, rounded to 10', () => {
    expect(plannedKcal(run(0, 60, 'moderate'), 70)).toBe(560);
    expect(plannedKcal(run(0, 30, 'easy'))).toBe(180);
  });
});

describe('compareDay', () => {
  const plan = [run(0, 40)];
  it('is a rest day with no plan and no workout, and extra with a workout', () => {
    expect(compareDay('2026-11-10', plan, [], '2026-11-10').status).toBe('rest');
    expect(compareDay('2026-11-10', plan, [wo('2026-11-10', 20)], '2026-11-10').status).toBe('extra');
  });
  it('is upcoming today or later, missed before today', () => {
    expect(compareDay('2026-11-09', plan, [], '2026-11-09').status).toBe('upcoming');
    expect(compareDay('2026-11-09', plan, [], '2026-11-10').status).toBe('missed');
  });
  it('is done at 90% or more, partial below, with the difference', () => {
    expect(compareDay('2026-11-09', plan, [wo('2026-11-09', 36)], '2026-11-09').status).toBe('done');
    const p = compareDay('2026-11-09', plan, [wo('2026-11-09', 25)], '2026-11-09');
    expect(p).toMatchObject({ status: 'partial', diffMin: -15 });
    expect(explainDay(p)).toMatch(/15 min short/);
  });
  it('adds several workouts on one day', () => {
    expect(compareDay('2026-11-09', plan, [wo('2026-11-09', 20), wo('2026-11-09', 25)], '2026-11-09').actualMin).toBe(45);
  });
});

describe('week summary', () => {
  it('counts planned and completed sessions', () => {
    const plan = [run(0, 40), run(2, 30), run(4, 60)];
    const s = summarizeWeek('2026-11-12', plan, [wo('2026-11-09', 40), wo('2026-11-11', 10)], '2026-11-12');
    expect(s).toMatchObject({ sessionsPlanned: 3, sessionsDone: 1, plannedMin: 130, actualMin: 50 });
    expect(s.days.map((d) => d.status)).toEqual(['done', 'rest', 'partial', 'rest', 'upcoming', 'rest', 'rest']);
  });
});

describe('training calories used for the goal', () => {
  const plan = [run(0, 60, 'moderate')];
  it('uses the planned estimate for today until a workout is imported, then the real number', () => {
    expect(trainingKcalForGoal('2026-11-09', plan, [], '2026-11-09', 70)).toBe(560);
    expect(trainingKcalForGoal('2026-11-09', plan, [wo('2026-11-09', 50, 400)], '2026-11-09', 70)).toBe(400);
  });
  it('uses nothing for a past day with no workout, and nothing when the imported workout has no calories', () => {
    expect(trainingKcalForGoal('2026-11-09', plan, [], '2026-11-10', 70)).toBe(0);
    expect(trainingKcalForGoal('2026-11-09', plan, [wo('2026-11-09', 50)], '2026-11-09', 70)).toBe(0);
  });
});

describe('validation', () => {
  it('rejects bad sessions', () => {
    expect(isValidSession(run(0, 45))).toBe(true);
    expect(isValidSession({ ...run(0), weekday: 7 })).toBe(false);
    expect(isValidSession({ ...run(0), durationMin: 2 })).toBe(false);
    expect(isValidSession({ ...run(0), intensity: 'extreme' as never })).toBe(false);
  });
});
