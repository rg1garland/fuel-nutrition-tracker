import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { UnitSystem } from '../core/units';

interface UnitState {
  system: UnitSystem;
  setSystem: (s: UnitSystem) => void;
}

/** Pounds, inches and ounces by default. Kept on this device only, like the theme. Stored data is always metric. */
export const useUnits = create<UnitState>()(
  persist((set) => ({ system: 'us', setSystem: (system) => set({ system }) }), {
    name: 'fuel-units-v1',
    version: 1,
    storage: createJSONStorage(() => AsyncStorage),
    partialize: (s) => ({ system: s.system }),
  }),
);
