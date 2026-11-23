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
  setDate: (d: string) => void;
  setSelected: (s: MealSlot) => void;
  unlock: (d: string) => void;
}

export const useDayView = create<DayViewState>()((set) => ({
  date: dateKey(new Date()),
  selected: slotForHour(new Date().getHours()),
  unlockedDate: null,
  // Moving to another day locks the one you left.
  setDate: (date) => set({ date, unlockedDate: null }),
  setSelected: (selected) => set({ selected }),
  unlock: (unlockedDate) => set({ unlockedDate }),
}));

/** A day that is over is locked until it is unlocked on purpose. Today and future days are never locked. */
export function isDayLocked(date: string, unlockedDate: string | null, today = dateKey(new Date())): boolean {
  return date < today && unlockedDate !== date;
}
