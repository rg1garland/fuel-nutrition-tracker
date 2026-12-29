import { useMemo, useState } from 'react';
import { addDays, dateKey, dayTotals, entriesForDate, nutrientCoverage, resolveEntries } from '../../core/calc';
import { dailyValues } from '../../core/dailyValues';
import { visibleMicroKeys } from '../../core/plans';
import { buildReport, previousDays } from '../../core/report';
import { useDayTargets } from '../../lib/dayTargets';
import { prettyDate } from '../../lib/format';
import { usePlan } from '../../lib/plan';
import { useStore } from '../../store';
import { Body, Btn, Card, Heading, Muted, Row, Screen } from '../../ui/components';
import { WeekBoard } from '../../ui/WeekBoard';

export default function Report() {
  const plan = usePlan();
  const { entries, foods, foodSnapshots, profile, priorityNutrients, workouts } = useStore();
  const todayKey = dateKey(new Date());
  const [date, setDate] = useState(todayKey);
  const { targets, extraKcal } = useDayTargets(date);

  const report = useMemo(() => {
    const dayEntries = entriesForDate(entries, date);
    const resolved = resolveEntries(dayEntries, foods, foodSnapshots);
    const totals = dayTotals(resolved);
    const nutrients = visibleMicroKeys(plan, priorityNutrients);
    const week = previousDays(date).map((d) => dayTotals(resolveEntries(entriesForDate(entries, d), foods, foodSnapshots)).calories ?? 0);
    return buildReport({
      date,
      extraKcal,
      totals,
      targets,
      dailyValues: dailyValues(targets, profile),
      nutrients,
      coverage: Object.fromEntries(nutrients.map((k) => [k, nutrientCoverage(resolved, k)])),
      workouts: workouts.filter((w) => w.date === date),
      entryCount: dayEntries.length,
      weekCalories: week,
    });
  }, [entries, foods, foodSnapshots, targets, extraKcal, profile, plan, priorityNutrients, workouts, date]);

  return (
    <Screen>
      <Row>
        <Btn label="Previous day" variant="secondary" onPress={() => setDate(addDays(date, -1))} />
        <Heading>{prettyDate(date, todayKey)}</Heading>
        <Btn label="Next day" variant="secondary" onPress={() => setDate(addDays(date, 1))} />
      </Row>
      <Card>
        <Heading>{report.headline}</Heading>
        {report.lines.map((l) => (l.tone === 'info' ? <Muted key={l.text}>{l.text}</Muted> : <Body key={l.text}>{`${l.tone === 'good' ? '✓ ' : '• '}${l.text}`}</Body>))}
      </Card>
      <WeekBoard key={date} anchor={date} editable />
      <Muted>Races, your next workouts, recovery and workout food are on the Train tab.</Muted>
    </Screen>
  );
}
