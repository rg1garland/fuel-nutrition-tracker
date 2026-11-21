import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';
import { addDays } from '../core/calc';
import { compareDay, explainDay, summarizeWeek, WEEKDAYS, weekdayOf, type DayStatus } from '../core/trainingPlan';
import { useStore } from '../store';
import { Bar, Body, Btn, Card, Heading, Muted, Row } from './components';
import { useColors } from './theme';

const LABEL: Record<DayStatus, string> = { rest: 'Rest', upcoming: 'Planned', done: 'Done', partial: 'Partly', missed: 'Missed', extra: 'Extra' };

/** Planned versus actual training for one day, and for the week it sits in. */
export function WeekCard({ date, today }: { date: string; today: string }) {
  const router = useRouter();
  const colors = useColors();
  const workouts = useStore((s) => s.workouts);
  const trainingPlan = useStore((s) => s.trainingPlan);
  const weightKg = useStore((s) => s.profile?.weightKg);

  const week = useMemo(() => summarizeWeek(date, trainingPlan, workouts, today, weightKg), [date, trainingPlan, workouts, today, weightKg]);
  const day = useMemo(() => compareDay(date, trainingPlan, workouts, today, weightKg), [date, trainingPlan, workouts, today, weightKg]);
  const tomorrow = useMemo(() => compareDay(addDays(date, 1), trainingPlan, workouts, today, weightKg), [date, trainingPlan, workouts, today, weightKg]);

  const barColor = (s: DayStatus) => (s === 'done' || s === 'extra' ? colors.primary : s === 'partial' ? colors.carbs : colors.border);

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
          {week.days.map((d) => (
            <View key={d.date} style={{ gap: 4 }} accessibilityLabel={`${WEEKDAYS[weekdayOf(d.date)]} ${LABEL[d.status]}`}>
              <Row>
                <Body>{`${WEEKDAYS[weekdayOf(d.date)]}${d.date === date ? ' (shown)' : ''}`}</Body>
                <Muted>{`${LABEL[d.status]} · ${d.actualMin}/${d.plannedMin} min`}</Muted>
              </Row>
              <Bar value={d.actualMin} max={Math.max(d.plannedMin, d.actualMin, 1)} color={barColor(d.status)} />
            </View>
          ))}
        </>
      )}
      <Btn label={trainingPlan.length ? 'Edit weekly plan' : 'Set up weekly plan'} variant="secondary" onPress={() => router.push('/plan')} />
    </Card>
  );
}
