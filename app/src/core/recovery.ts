import type { Intensity } from './trainingPlan';
import type { Workout } from './workouts';

/** How the person says they feel today, 1 (wiped out or sore) to 5 (great). */
export interface CheckIn {
  /** The date, so there is one per day. */
  id: string;
  date: string;
  feeling: number;
}

export const FEELINGS: { value: number; label: string }[] = [
  { value: 1, label: 'Wiped out' },
  { value: 2, label: 'Tired' },
  { value: 3, label: 'OK' },
  { value: 4, label: 'Good' },
  { value: 5, label: 'Great' },
];

export const isValidCheckIn = (c: Partial<CheckIn>): c is CheckIn =>
  typeof c.id === 'string' && typeof c.date === 'string' && c.id === c.date && Number.isInteger(c.feeling) && c.feeling! >= 1 && c.feeling! <= 5;

/** Hours of recovery per hour of training, by effort. A rough rule of thumb, not a measurement. */
const HOURS_PER_HOUR: Record<Intensity, number> = { easy: 8, moderate: 16, hard: 28 };
const MAX_HOURS = 72;
const MIN_HOURS = 4;
const WINDOW_HOURS = 96;

/** Effort from calories burned per kg per hour, roughly the activity's MET value. No calories means moderate. */
export function intensityOf(w: Workout, weightKg = 70): Intensity {
  if (!w.calories || w.durationSec <= 0) return 'moderate';
  const met = w.calories / (weightKg * (w.durationSec / 3600));
  return met < 6 ? 'easy' : met < 9 ? 'moderate' : 'hard';
}

export const recoveryHoursFor = (w: Workout, weightKg = 70) =>
  Math.min(MAX_HOURS, Math.max(MIN_HOURS, (w.durationSec / 3600) * HOURS_PER_HOUR[intensityOf(w, weightKg)]));

/** A bad day makes recovery take longer; a good one shortens it a little. */
const FEELING_FACTOR: Record<number, number> = { 1: 1.5, 2: 1.25, 3: 1, 4: 0.9, 5: 0.85 };

/**
 * Optional measurements from a watch or health app. Nothing feeds these yet; they are here so a device
 * connection can plug in later. Positive restingHrDelta (bpm above the person's usual) and negative hrvDeltaPct
 * both suggest less recovery.
 */
export interface DeviceSignals {
  sleepHours?: number;
  restingHrDelta?: number;
  hrvDeltaPct?: number;
}

export interface RecoveryStatus {
  /** Estimated hours until fully recovered from recent training. 0 means recovered. */
  hoursLeft: number;
  readyAt: number | null;
  lastWorkout: Workout | null;
  level: 'recovered' | 'almost' | 'recovering';
  message: string;
  /** Extra line when the person said they feel tired. */
  caution: string | null;
  usedCheckIn: boolean;
  usedDevice: boolean;
}

function deviceFactor(s?: DeviceSignals): number {
  if (!s) return 1;
  let f = 1;
  if (s.sleepHours !== undefined) f *= s.sleepHours < 6 ? 1.2 : s.sleepHours >= 8 ? 0.95 : 1;
  if (s.restingHrDelta !== undefined && s.restingHrDelta >= 5) f *= 1.15;
  if (s.hrvDeltaPct !== undefined && s.hrvDeltaPct <= -10) f *= 1.15;
  return f;
}

/**
 * Estimated recovery from imported workouts in the last four days, adjusted by the day's check-in and any device signals.
 * It is a planning aid, not a medical measurement.
 */
export function recoveryStatus(workouts: Workout[], now: number, weightKg = 70, checkIn?: CheckIn | null, device?: DeviceSignals): RecoveryStatus {
  const recent = workouts.filter((w) => w.startedAt <= now && w.startedAt >= now - WINDOW_HOURS * 3600_000).sort((a, b) => a.startedAt - b.startedAt);
  let readyAt: number | null = null;
  for (const w of recent) {
    const end = w.startedAt + w.durationSec * 1000;
    const carry: number = readyAt !== null && readyAt > end ? (readyAt - end) / 3600_000 : 0;
    readyAt = end + (recoveryHoursFor(w, weightKg) + 0.4 * carry) * 3600_000;
  }
  const factor = (checkIn ? (FEELING_FACTOR[checkIn.feeling] ?? 1) : 1) * deviceFactor(device);
  const raw = readyAt ? Math.max(0, (readyAt - now) / 3600_000) : 0;
  const hoursLeft = Math.round(raw * factor);
  const tired = !!checkIn && checkIn.feeling <= 2;
  let level: RecoveryStatus['level'] = 'recovered';
  let message = recent.length ? 'Recovered from recent training. You are ready for a hard session.' : 'No recent workouts, so nothing to recover from.';
  if (hoursLeft > 12) {
    level = 'recovering';
    message = `About ${hoursLeft} hours until fully recovered. Easy movement is fine meanwhile.`;
  } else if (hoursLeft > 0) {
    level = 'almost';
    message = `Almost recovered: about ${hoursLeft} hours. An easy session is fine now.`;
  }
  return {
    hoursLeft,
    readyAt: readyAt ? Math.round(now + hoursLeft * 3600_000) : null,
    lastWorkout: recent[recent.length - 1] ?? null,
    level,
    message,
    caution: tired ? 'You said you feel tired. An easy day or rest may suit you. If you have pain or anything unusual, check with a health professional.' : null,
    usedCheckIn: !!checkIn,
    usedDevice: !!device && Object.values(device).some((v) => v !== undefined),
  };
}
