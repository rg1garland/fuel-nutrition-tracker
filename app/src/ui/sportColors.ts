import type { Palette } from './palette';

/** Sports that get their own colour, in the order they stack in a day's bar. Anything else shares grey. */
export const SPORT_ORDER = ['Running', 'Cycling', 'Swimming', 'Walking', 'Hiking', 'Strength', 'Rowing'] as const;

export function sportColor(sport: string, c: Palette): string {
  switch (sport) {
    case 'Running': return c.calories;
    case 'Cycling': return c.protein;
    case 'Swimming': return c.teal;
    case 'Walking': return c.carbs;
    case 'Hiking': return c.purple;
    case 'Strength': return c.fat;
    case 'Rowing': return c.primaryDark;
    default: return c.neutral;
  }
}

/** Groups into the sport's own name, or "Other" for the ones without a colour. */
export function sportGroup(sport: string): string {
  return (SPORT_ORDER as readonly string[]).includes(sport) ? sport : 'Other';
}

export const sportRank = (group: string) => {
  const i = (SPORT_ORDER as readonly string[]).indexOf(group);
  return i === -1 ? SPORT_ORDER.length : i;
};
