import { describe, expect, it } from 'vitest';
import type { PlannedSession } from './trainingPlan';
import { daysBetween, isRealDate, moveWorkout, shiftWeek, weekBoard } from './weekBoard';
import type { Workout } from './workouts';

const run = (id: string, date: string, startedAt: number, min = 45): Workout => ({ id, date, startedAt, sport: 'Running', durationSec: min * 60, calories: 400 });

describe('moveWorkout', () => {
  it('changes the day and shifts the start time by the same days, keeping the id', () => {
    const w = run('a', '2026-11-24', Date.UTC(2026, 10, 24, 12));
    const m = moveWorkout(w, '2026-11-22');
    expect(m.date).toBe('2026-11-22');
    expect(m.startedAt).toBe(Date.UTC(2026, 10, 22, 12));
    expect(m.id).toBe('a');
    expect(m.durationSec).toBe(w.durationSec);
  });
  it('ignores a bad or unchanged date', () => {
    const w = run('a', '2026-11-24', 1);
    expect(moveWorkout(w, '2026-13-40')).toBe(w);
    expect(moveWorkout(w, 'tomorrow')).toBe(w);
    expect(moveWorkout(w, '2026-11-24')).toBe(w);
  });
});

describe('dates', () => {
  it('counts days and validates', () => {
    expect(daysBetween('2026-11-24', '2026-11-22')).toBe(-2);
    expect(daysBetween('2026-02-28', '2026-03-01')).toBe(1);
    expect(isRealDate('2026-02-30')).toBe(false);
    expect(isRealDate('2026-02-28')).toBe(true);
    expect(shiftWeek('2026-11-23', -1)).toBe('2026-11-16');
  });
});

describe('weekBoard', () => {
  const plan: PlannedSession[] = [{ id: 'p', weekday: 1, sport: 'Running', durationMin: 60, intensity: 'moderate' }];
  it('lists seven days Monday to Sunday with each day\'s workouts in time order', () => {
    const ws = [run('b', '2026-11-25', 2000), run('c', '2026-11-25', 1000, 30), run('d', '2026-12-05', 1)];
    const days = weekBoard('2026-11-26', plan, ws, '2026-11-26');
    expect(days.map((d) => d.date)).toEqual(['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29']);
    expect(days[2].workouts.map((w) => w.id)).toEqual(['c', 'b']);
    expect(days[2].actualMin).toBe(75);
    expect(days[1].plannedMin).toBe(60);
    expect(days[1].status).toBe('missed');
    expect(days.flatMap((d) => d.workouts).some((w) => w.id === 'd')).toBe(false);
  });
});
