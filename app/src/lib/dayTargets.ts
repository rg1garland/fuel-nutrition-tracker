import { useMemo } from 'react';
import { dateKey } from '../core/calc';
import { trainingKcalForGoal } from '../core/trainingPlan';
import { targetsForDay } from '../core/trainingTargets';
import { useStore } from '../store';
import { usePlan } from './plan';

/** The goals for one date: the saved targets, plus the training adjustment on the Athlete plan (planned until a real workout is imported). */
export function useDayTargets(date: string) {
  const plan = usePlan();
  const targets = useStore((s) => s.targets);
  const workouts = useStore((s) => s.workouts);
  const trainingPlan = useStore((s) => s.trainingPlan);
  const weightKg = useStore((s) => s.profile?.weightKg);
  return useMemo(() => {
    const kcal = trainingKcalForGoal(date, trainingPlan, workouts, dateKey(new Date()), weightKg);
    return targetsForDay(targets, workouts.filter((w) => w.date === date), plan, kcal);
  }, [targets, workouts, trainingPlan, weightKg, date, plan]);
}
