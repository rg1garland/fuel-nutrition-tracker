export const lightColors = {
  bg: '#F5F6F3',
  card: '#FFFFFF',
  text: '#1B1F1A',
  muted: '#5F675E',
  border: '#E1E4DE',
  primary: '#2E7D4F',
  primaryDark: '#1F5C38',
  onPrimary: '#FFFFFF',
  danger: '#B3261E',
  track: '#E8EBE5',
  calories: '#E0732B',
  protein: '#2F7DC0',
  carbs: '#C99112',
  fat: '#B14C84',
  neutral: '#8A918A',
};

export type Palette = typeof lightColors;

/** Dark values keep text at 4.5:1 or better on the background and card colors. */
export const darkColors: Palette = {
  bg: '#101310',
  card: '#1A1E19',
  text: '#E9EDE7',
  muted: '#A3ABA1',
  border: '#2E352D',
  primary: '#5DBB86',
  primaryDark: '#86D6A6',
  onPrimary: '#08150D',
  danger: '#FF8E86',
  track: '#2A312A',
  calories: '#F0924F',
  protein: '#63ADEA',
  carbs: '#E4B13A',
  fat: '#DB7FAF',
  neutral: '#8F978D',
};

export type ThemePreference = 'system' | 'light' | 'dark';

export function resolveScheme(preference: ThemePreference, system: string | null | undefined): 'light' | 'dark' {
  if (preference === 'light' || preference === 'dark') return preference;
  return system === 'dark' ? 'dark' : 'light';
}
