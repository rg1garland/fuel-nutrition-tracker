import { useMemo } from 'react';
import { useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { darkColors, lightColors, resolveScheme, type Palette, type ThemePreference } from './palette';

export { lightColors, darkColors, resolveScheme, type Palette, type ThemePreference };

interface ThemeState {
  preference: ThemePreference;
  setPreference: (p: ThemePreference) => void;
}

/** The person's choice, kept on this device only. "system" follows the phone or browser setting. */
export const useThemePreference = create<ThemeState>()(
  persist((set) => ({ preference: 'system', setPreference: (preference) => set({ preference }) }), {
    name: 'fuel-theme-v1',
    version: 1,
    storage: createJSONStorage(() => AsyncStorage),
    partialize: (s) => ({ preference: s.preference }),
  }),
);

export function useScheme(): 'light' | 'dark' {
  const preference = useThemePreference((s) => s.preference);
  return resolveScheme(preference, useColorScheme());
}

/** Colors for the current theme. Components call this so they redraw when the theme changes. */
export function useColors(): Palette {
  return useScheme() === 'dark' ? darkColors : lightColors;
}

export function useThemedStyles<T>(make: (c: Palette) => T): T {
  const c = useColors();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => make(c), [c]);
}

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 };
