// Brand colors: slate #394444 and orange #F19011. Slate carries the bars, headings and links; orange carries the main buttons and progress.
export const lightColors = {
  bg: '#F3F5F5',
  card: '#FFFFFF',
  text: '#1E2626',
  muted: '#566262',
  border: '#DCE2E2',
  primary: '#F19011',
  primaryDark: '#394444',
  onPrimary: '#1E2626',
  danger: '#B3261E',
  track: '#E3E8E8',
  calories: '#F19011',
  protein: '#2F7DC0',
  carbs: '#5E9E4A',
  fat: '#B14C84',
  teal: '#1F9E92',
  purple: '#7A5AC0',
  neutral: '#8A9393',
  chrome: '#394444',
  onChrome: '#FFFFFF',
  chromeMuted: '#B8C4C4',
  chromeActive: '#F6A83A',
};

export type Palette = typeof lightColors;

/** Dark values keep text at 4.5:1 or better on the background and card colors. */
export const darkColors: Palette = {
  bg: '#1C2323',
  card: '#273030',
  text: '#ECEFEF',
  muted: '#A9B4B4',
  border: '#3A4747',
  primary: '#F19011',
  primaryDark: '#F5B04F',
  onPrimary: '#1C2323',
  danger: '#FF8E86',
  track: '#394444',
  calories: '#F19011',
  protein: '#63ADEA',
  carbs: '#8BC56F',
  fat: '#DB7FAF',
  teal: '#4CC7BA',
  purple: '#A98BE8',
  neutral: '#8F9A9A',
  chrome: '#394444',
  onChrome: '#ECEFEF',
  chromeMuted: '#B8C4C4',
  chromeActive: '#F6A83A',
};

export type ThemePreference = 'system' | 'light' | 'dark';

export function resolveScheme(preference: ThemePreference, system: string | null | undefined): 'light' | 'dark' {
  if (preference === 'light' || preference === 'dark') return preference;
  return system === 'dark' ? 'dark' : 'light';
}
