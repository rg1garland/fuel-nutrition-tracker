import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { addDays } from '../core/calc';
import { compareDay, explainDay, summarizeWeek } from '../core/trainingPlan';
import { useStore } from '../store';
import { Body, Btn, Card, Heading, Muted } from './components';

/** Planned versus actual training for one day, and for the week it sits in. */
export function WeekCard({ date, today }: { date: string; today: string }) {
  const router = useRouter();
  const workouts = useStore((s) => s.workouts);
  const trainingPlan = useStore((s) => s.trainingPlan);
  const weightKg = useStore((s) => s.profile?.weightKg);

  const week = useMemo(() => summarizeWeek(date, trainingPlan, workouts, today, weightKg), [date, trainingPlan, workouts, today, weightKg]);
  const day = useMemo(() => compareDay(date, trainingPlan, workouts, today, weightKg), [date, trainingPlan, workouts, today, weightKg]);
  const tomorrow = useMemo(() => compareDay(addDays(date, 1), trainingPlan, workouts, today, weightKg), [date, trainingPlan, workouts, today, weightKg]);


  return (
    <Card>
      <Heading>Training plan</Heading>
      {trainingPlan.length === 0 ? (
        <Muted>No plan yet. Add the sessions you want in a typical week.</Muted>
      ) : (
        <>
          <Body>{explainDay(day, tomorrow)}</Body>
          {day.plannedMin > 0 || day.actualMin > 0 ? (
            <Muted>{`Planned ${day.plannedMin} min${day.plannedKcal ? ` (about ${day.plannedKcal} kcal)` : ''} · Done ${day.actualMin} min${day.actualKcal ? ` (${day.actualKcal} kcal)` : ''}`}</Muted>
          ) : null}
          <Heading>{`This week: ${week.actualMin} of ${week.plannedMin} min planned`}</Heading>
          <Muted>{`${week.sessionsDone} of ${week.sessionsPlanned} planned days completed`}</Muted>
        </>
      )}
      <Btn label={trainingPlan.length ? 'Edit weekly plan' : 'Set up weekly plan'} variant="secondary" onPress={() => router.push('/plan')} />
    </Card>
  );
}
