import { useMemo } from 'react';
import { daysBetween } from '../core/races';
import { upNext } from '../core/upNext';
import { useStore } from '../store';
import { Body, Card, Heading, Muted } from './components';
import { dayLabel, todayKey } from './trainShared';

export function NextUpCard() {
  const { trainingPlan, races, workouts, profile } = useStore();
  const today = todayKey();
  const u = useMemo(() => upNext(trainingPlan, races, workouts, today, profile?.weightKg), [trainingPlan, races, workouts, today, profile?.weightKg]);

  return (
    <Card>
      <Heading>Next up</Heading>
      {u.race && u.daysToRace !== null && u.phase && u.phase.name !== 'base' ? (
        <Body>{`${u.race.name}: ${u.daysToRace === 0 ? 'today' : u.daysToRace > 0 ? `in ${u.daysToRace} day${u.daysToRace === 1 ? '' : 's'}` : `${-u.daysToRace} day${u.daysToRace === -1 ? '' : 's'} ago`} · ${u.phase.label}`}</Body>
      ) : null}
      {trainingPlan.length === 0 ? <Muted>No weekly plan yet. Set one up and your next sessions will show here.</Muted> : null}
      {trainingPlan.length > 0 && u.upcoming.length === 0 ? <Muted>No sessions coming up. Rest, or add to your plan.</Muted> : null}
      {u.upcoming.map((x) => {
        const trimmed = x.minutes !== x.session.durationMin;
        const away = daysBetween(today, x.date);
        return (
          <Body key={`${x.date}-${x.session.id}`}>{`${dayLabel(x.date, today)}${away > 1 ? ` (in ${away} days)` : ''}: ${x.session.sport} ${x.minutes} min, ${x.session.intensity}, about ${x.kcal} kcal${trimmed ? ` (trimmed from ${x.session.durationMin} min for ${u.phase?.label.toLowerCase()})` : ''}`}</Body>
        );
      })}
      {trainingPlan.length > 0 ? <Muted>{`Done so far: ${u.weekDoneMin} of ${u.weekTargetMin} planned minutes this week.`}</Muted> : null}
      {u.phase && u.phase.advice ? <Muted>{u.phase.advice}</Muted> : null}
    </Card>
  );
}
