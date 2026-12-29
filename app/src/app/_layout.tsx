import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useHydrated, useStorageProblem } from '../store';
import { useDayView } from '../lib/dayView';
import { useWidgetSync } from '../lib/widgetSync';
import { startAutoSync, useAccount } from '../sync';
import { RecoveryScreen } from '../ui/RecoveryScreen';
import { UndoBar } from '../ui/UndoBar';
import { useColors } from '../ui/theme';

/** Restores the sign-in, then syncs and catches up with the clock on start and whenever the app returns to the foreground. */
function useAccountBoot(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    const stopAuto = startAutoSync();
    void useAccount.getState().init().then(() => useAccount.getState().syncNow());
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') {
        useDayView.getState().refresh();
        void useAccount.getState().refreshPlan();
        void useAccount.getState().syncNow();
      }
    });
    return () => {
      stopAuto();
      sub.remove();
    };
  }, [enabled]);
}

export default function RootLayout() {
  const colors = useColors();
  const ready = useHydrated();
  const problem = useStorageProblem((s) => s.problem);
  useAccountBoot(ready);
  useWidgetSync(ready);
  if (!ready) return problem ? <RecoveryScreen problem={problem} /> : null;
  return (
    <>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerBackTitle: 'Back', headerTintColor: colors.onChrome, headerStyle: { backgroundColor: colors.chrome }, headerTitleStyle: { color: colors.onChrome }, contentStyle: { backgroundColor: colors.bg } }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Back' }} />
        <Stack.Screen name="add-food" options={{ title: 'Add food' }} />
        <Stack.Screen name="search-results" options={{ title: 'Search results' }} />
        <Stack.Screen name="food/[id]" options={{ title: 'Food' }} />
        <Stack.Screen name="food/new" options={{ title: 'Custom food' }} />
        <Stack.Screen name="meal/new" options={{ title: 'New meal' }} />
        <Stack.Screen name="race" options={{ title: 'Add a race' }} />
        <Stack.Screen name="plan" options={{ title: 'Weekly plan' }} />
        <Stack.Screen name="privacy" options={{ title: 'Privacy policy' }} />
        <Stack.Screen name="reset" options={{ title: 'Reset password' }} />
        <Stack.Screen name="scan" options={{ title: 'Scan barcode', presentation: 'modal', headerShown: false }} />
      </Stack>
      <UndoBar />
    </>
  );
}
