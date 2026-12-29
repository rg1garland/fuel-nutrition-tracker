import { create } from 'zustand';
import { dateKey } from '../core/calc';
import { slotForHour } from './format';
import type { MealSlot } from '../core/types';

/**
 * What the Today screen is looking at right now: which day, which meal the next food goes to, and whether a past day was unlocked.
 * Kept in memory only (a fresh launch starts on today), and shared so the Add button in the tab bar knows where to send the food.
 */
interface DayViewState {
  date: string;
  selected: MealSlot;
  unlockedDate: string | null;
  /** The real day when this was last brought up to date. */
  today: string;
  /** When the person last picked a meal themselves. */
  pickedAt: number;
  setDate: (d: string) => void;
  setSelected: (s: MealSlot) => void;
  unlock: (d: string) => void;
  /** Called when the app comes back to the front: a new day starts on today, and the meal follows the clock again. */
  refresh: (now?: Date) => void;
}

/** A meal picked by hand is kept this long, so stepping out of the app while logging does not change it. */
const KEEP_PICK_MS = 60 * 60_000;

export const useDayView = create<DayViewState>()((set) => ({
  date: dateKey(new Date()),
  selected: slotForHour(new Date().getHours()),
  unlockedDate: null,
  today: dateKey(new Date()),
  pickedAt: 0,
  // Moving to another day locks the one you left.
  setDate: (date) => set({ date, unlockedDate: null }),
  setSelected: (selected) => set({ selected, pickedAt: Date.now() }),
  unlock: (unlockedDate) => set({ unlockedDate }),
  refresh: (now = new Date()) =>
    set((s) => {
      const today = dateKey(now);
      const newDay = today !== s.today;
      return {
        ...(newDay ? { today, date: today, unlockedDate: null } : {}),
        ...(newDay || now.getTime() - s.pickedAt > KEEP_PICK_MS ? { selected: slotForHour(now.getHours()) } : {}),
      };
    }),
}));

/** A day that is over is locked until it is unlocked on purpose. Today and future days are never locked. */
export function isDayLocked(date: string, unlockedDate: string | null, today = dateKey(new Date())): boolean {
  return date < today && unlockedDate !== date;
}
