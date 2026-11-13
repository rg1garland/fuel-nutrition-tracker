import { describe, expect, it } from 'vitest';
import { raceGoalLines, trainingSummary } from './raceProgress';
import type { PlannedSession } from './trainingPlan';
import type { Workout } from './workouts';

// 2026-11-09 is a Monday.
const plan: PlannedSession[] = [{ id: 'a', weekday: 0, sport: 'Running', durationMin: 60, intensity: 'easy' }];
const wo = (date: string, min: number): Workout => ({ id: date + min, date, startedAt: 0, sport: 'Running', durationSec: min * 60 });

describe('training summary', () => {
  it('compares Mondays since the first workout against the plan', () => {
    const s = trainingSummary(plan, [wo('2026-11-02', 60), wo('2026-10-26', 30), wo('2026-10-19', 60)], '2026-11-09');
    expect(s).toMatchObject({ plannedMin: 180, actualMin: 150, workouts: 3, longestMin: 60 });
    expect(s.consistency).toBeCloseTo(0.833, 2);
    expect(s.weeklyAvgMin).toBe(38);
  });
  it('does not count days before the first workout against the person', () => {
    const s = trainingSummary(plan, [wo('2026-11-02', 60)], '2026-11-09');
    expect(s).toMatchObject({ plannedMin: 60, actualMin: 60 });
    expect(s.consistency).toBe(1);
    expect(trainingSummary(plan, [], '2026-11-09')).toMatchObject({ plannedMin: 0, consistency: null });
  });
  it('has no consistency without a plan, and counts today\'s workout as a workout', () => {
    const s = trainingSummary([], [wo('2026-11-09', 60)], '2026-11-09');
    expect(s.consistency).toBeNull();
    expect(s.workouts).toBe(1);
  });
});

describe('race goal lines', () => {
  const race = { id: 'r', name: 'Half', date: '2026-12-06', sport: 'Running', goalMin: 120 };
  it('reports steadiness and the longest session against the goal time', () => {
    const s = trainingSummary(plan, [wo('2026-11-02', 90), wo('2026-10-26', 60), wo('2026-10-19', 60), wo('2026-10-12', 60)], '2026-11-09');
    const text = raceGoalLines(race, s, '2026-11-09').map((l) => l.text).join(' ');
    expect(text).toMatch(/did 100% of the planned/);
    expect(text).toMatch(/longest recent session was 90 min, 75% of your 120 min goal/);
  });
  it('says so when nothing was imported, and is silent after the race', () => {
    const s = trainingSummary(plan, [], '2026-11-09');
    expect(raceGoalLines(race, s, '2026-11-09').map((l) => l.text).join(' ')).toMatch(/No workouts imported/);
    expect(raceGoalLines(race, s, '2026-12-07')).toEqual([]);
  });
});
