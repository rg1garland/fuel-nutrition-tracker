import { describe, expect, it } from 'vitest';
import { fuelForSession, raceCarbPlan } from './fuelPrep';
import { daysBetween, isValidDateKey, isValidRace, nextRace, phaseFor, type Race } from './races';
import { recoveryStatus, recoveryHoursFor, intensityOf } from './recovery';
import type { PlannedSession } from './trainingPlan';
import { upNext } from './upNext';
import type { Workout } from './workouts';

const H = 3600_000;
const wk = (startedAt: number, min: number, calories?: number): Workout => ({ id: `${startedAt}${min}`, date: '2026-11-09', startedAt, sport: 'Running', durationSec: min * 60, calories });

describe('dates and races', () => {
  it('validates dates', () => {
    expect(isValidDateKey('2026-02-29')).toBe(false);
    expect(isValidDateKey('2028-02-29')).toBe(true);
    expect(isValidDateKey('11/09/2026')).toBe(false);
    expect(daysBetween('2026-11-09', '2026-12-09')).toBe(30);
  });
  it('rejects bad races', () => {
    const ok: Race = { id: 'r', name: 'Turkey Trot 10K', date: '2026-11-26', sport: 'Running', goalMin: 55 };
    expect(isValidRace(ok)).toBe(true);
    expect(isValidRace({ ...ok, name: ' ' })).toBe(false);
    expect(isValidRace({ ...ok, date: '2026-13-01' })).toBe(false);
    expect(isValidRace({ ...ok, goalMin: 1 })).toBe(false);
  });
  it('maps days to race onto phases', () => {
    const p = (d: number) => phaseFor('2026-11-09', `2026-11-${String(9 + d).padStart(2, '0')}`).name;
    expect(p(0)).toBe('raceDay');
    expect(p(3)).toBe('raceWeek');
    expect(p(7)).toBe('raceWeek');
    expect(phaseFor('2026-11-09', '2026-11-23').name).toBe('taper');
    expect(phaseFor('2026-11-09', '2026-12-20').name).toBe('peak');
    expect(phaseFor('2026-11-09', '2027-01-20').name).toBe('build');
    expect(phaseFor('2026-11-09', '2027-06-01').name).toBe('base');
    expect(phaseFor('2026-11-09', '2026-11-05').name).toBe('recovery');
  });
  it('picks the soonest upcoming race, else a very recent one', () => {
    const r = (id: string, date: string): Race => ({ id, name: id, date, sport: 'Running' });
    expect(nextRace([r('b', '2026-12-01'), r('a', '2026-11-20')], '2026-11-09')?.id).toBe('a');
    expect(nextRace([r('old', '2026-11-05')], '2026-11-09')?.id).toBe('old');
    expect(nextRace([r('ancient', '2026-10-01')], '2026-11-09')).toBeNull();
  });
});

describe('recovery estimate', () => {
  const now = Date.UTC(2026, 10, 9, 18);
  it('infers effort from calories and falls back to moderate', () => {
    expect(intensityOf(wk(0, 60, 300), 70)).toBe('easy');
    expect(intensityOf(wk(0, 60, 700), 70)).toBe('hard');
    expect(intensityOf(wk(0, 60), 70)).toBe('moderate');
  });
  it('is recovered with no recent workouts', () => {
    expect(recoveryStatus([], now)).toMatchObject({ hoursLeft: 0, level: 'recovered' });
  });
  it('takes longer after a longer, harder session, and shrinks as time passes', () => {
    const hard = wk(now - 1 * H, 60, 700);
    const easy = wk(now - 1 * H, 30, 150);
    const a = recoveryStatus([hard], now);
    expect(a.hoursLeft).toBeGreaterThan(recoveryStatus([easy], now).hoursLeft);
    expect(recoveryStatus([hard], now + 20 * H).hoursLeft).toBeLessThan(a.hoursLeft);
    expect(recoveryStatus([hard], now + 60 * H).hoursLeft).toBe(0);
  });
  it('stacks back-to-back sessions but caps a single session', () => {
    const one = recoveryStatus([wk(now - 2 * H, 60, 500)], now).hoursLeft;
    const two = recoveryStatus([wk(now - 26 * H, 60, 500), wk(now - 2 * H, 60, 500)], now).hoursLeft;
    expect(two).toBeGreaterThanOrEqual(one);
    expect(recoveryHoursFor(wk(0, 600, 9000))).toBe(72);
  });
  it('uses the check-in, and cautions when tired', () => {
    const w = wk(now - 1 * H, 60, 600);
    const base = recoveryStatus([w], now).hoursLeft;
    const tired = recoveryStatus([w], now, 70, { id: 'd', date: 'd', feeling: 1 });
    expect(tired.hoursLeft).toBeGreaterThan(base);
    expect(tired.caution).toMatch(/health professional/);
    expect(recoveryStatus([w], now, 70, { id: 'd', date: 'd', feeling: 5 }).hoursLeft).toBeLessThan(base);
  });
  it('accepts device signals when they exist', () => {
    const w = wk(now - 1 * H, 60, 600);
    const base = recoveryStatus([w], now).hoursLeft;
    const r = recoveryStatus([w], now, 70, null, { sleepHours: 5, hrvDeltaPct: -15 });
    expect(r.hoursLeft).toBeGreaterThan(base);
    expect(r.usedDevice).toBe(true);
  });
});

describe('nutrition prep', () => {
  it('keeps short easy sessions simple', () => {
    const f = fuelForSession(30, 'easy', 70);
    expect(f.light).toBe(true);
    expect(f.steps.map((s) => s.when)).toEqual(['Before', 'During', 'After']);
  });
  it('scales carbs and protein by body weight for a long session', () => {
    const f = fuelForSession(100, 'moderate', 70);
    const text = f.steps.map((s) => `${s.when}: ${s.text}`).join('\n');
    expect(f.light).toBe(false);
    expect(text).toMatch(/Day before.*420 to 560 g/);
    expect(text).toMatch(/2 to 3 hours before.*70 to 140 g/);
    expect(text).toMatch(/During.*30 to 60 g/);
    expect(text).toMatch(/Within 2 hours after.*20 g of protein.*70 to 85 g/);
  });
  it('raises hourly carbs only for very long sessions', () => {
    expect(fuelForSession(200, 'easy', 70).steps.find((s) => s.when === 'During')!.text).toMatch(/60 to 90/);
  });
  it('gives race carb guidance by duration', () => {
    expect(raceCarbPlan(undefined)).toMatch(/expected finish time/);
    expect(raceCarbPlan(60)).toMatch(/under 90 minutes/);
    expect(raceCarbPlan(240, 70)).toMatch(/490 to 700 g/);
  });
});

describe('up next', () => {
  // 2026-11-09 is a Monday.
  const s = (weekday: number, min: number): PlannedSession => ({ id: `s${weekday}`, weekday, sport: 'Running', durationMin: min, intensity: 'easy' });
  const plan = [s(0, 60), s(2, 40), s(5, 90)];
  it('lists remaining sessions and applies race-week volume', () => {
    const noRace = upNext(plan, [], [], '2026-11-09');
    expect(noRace.upcoming.map((u) => u.minutes)).toEqual([60, 40, 90]);
    const race: Race = { id: 'r', name: 'Half', date: '2026-11-14', sport: 'Running' };
    const r = upNext(plan, [race], [], '2026-11-09');
    expect(r.phase?.name).toBe('raceWeek');
    // Mon and Wed in race week, then the Monday after the race (recovery week). Race day itself is skipped.
    expect(r.upcoming.map((u) => u.minutes)).toEqual([30, 20, 30]);
    expect(r.upcoming.map((u) => u.date)).toEqual(['2026-11-09', '2026-11-11', '2026-11-16']);
    expect(r.daysToRace).toBe(5);
  });
  it('skips a day already done and the race day itself', () => {
    const done: Workout = { id: 'x', date: '2026-11-09', startedAt: Date.UTC(2026, 10, 9, 12), sport: 'Running', durationSec: 3600 };
    expect(upNext(plan, [], [done], '2026-11-09').upcoming[0].session.weekday).toBe(2);
    const race: Race = { id: 'r', name: 'Half', date: '2026-11-11', sport: 'Running' };
    expect(upNext(plan, [race], [], '2026-11-09').upcoming.some((u) => u.date === '2026-11-11')).toBe(false);
  });
});
