import { ExtensionStorage } from '@bacons/apple-targets';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { dateKey, dayTotals, entriesForDate, resolveEntries } from '../core/calc';
import { trainingKcalForGoal } from '../core/trainingPlan';
import { targetsForDay } from '../core/trainingTargets';
import { usePlanStore } from './plan';
import { buildWidgetSnapshot } from '../core/widget';
import { useStore } from '../store';

/** Placeholder id. Must match the widget target config and the App Group set up in the Apple developer account. */
export const APP_GROUP = 'group.com.example.fuel';

/** Pushes today's totals to the iOS home-screen widget whenever the log or goals change. Does nothing off iOS. */
export function useWidgetSync(enabled: boolean) {
  useEffect(() => {
    if (!enabled || Platform.OS !== 'ios') return;
    const push = () => {
      try {
        const { entries, foods, foodSnapshots, targets, workouts, trainingPlan, profile } = useStore.getState();
        const today = dateKey(new Date());
        const totals = dayTotals(resolveEntries(entriesForDate(entries, today), foods, foodSnapshots));
        new ExtensionStorage(APP_GROUP).set('snapshot', JSON.stringify(buildWidgetSnapshot(today, totals, targetsForDay(targets, workouts.filter((w) => w.date === today), usePlanStore.getState().plan, trainingKcalForGoal(today, trainingPlan, workouts, today, profile?.weightKg)).targets)));
        ExtensionStorage.reloadWidget();
      } catch {
        /* The widget is a convenience; never break the app for it. */
      }
    };
    push();
    return useStore.subscribe(push);
  }, [enabled]);
}
