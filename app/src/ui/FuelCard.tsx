import { useMemo } from 'react';
import { fuelForSession, raceCarbPlan } from '../core/fuelPrep';
import { nextRace, phaseFor } from '../core/races';
import { upNext } from '../core/upNext';
import { weightFromKg, weightUnit } from '../core/units';
import { useUnits } from '../lib/units';
import { useStore } from '../store';
import { Body, Card, Heading, Muted } from './components';
import { dayLabel, todayKey } from './trainShared';

export function FuelCard() {
  const { trainingPlan, races, workouts, profile } = useStore();
  const today = todayKey();
  const weight = profile?.weightKg;
  const system = useUnits((s) => s.system);
  const u = useMemo(() => upNext(trainingPlan, races, workouts, today, weight), [trainingPlan, races, workouts, today, weight]);
  const next = u.upcoming[0];
  const race = nextRace(races, today);
  const raceDays = race ? phaseFor(today, race.date).daysOut : null;
  const raceSoon = race && raceDays !== null && raceDays >= 0 && raceDays <= 14;

  if (!next && !raceSoon) {
    return (
      <Card>
        <Heading>Fuel for training</Heading>
        <Muted>Add sessions to your weekly plan and the food prep for your next workout will show here.</Muted>
      </Card>
    );
  }
  const fuel = next ? fuelForSession(next.minutes, next.session.intensity, weight) : null;
  const raceFuel = raceSoon && race && raceDays !== null && raceDays <= 3 && race.goalMin ? fuelForSession(race.goalMin, 'hard', weight) : null;

  return (
    <Card>
      <Heading>Fuel for training</Heading>
      {next && fuel ? (
        <>
          <Body>{`${dayLabel(next.date, today)}: ${next.session.sport} ${next.minutes} min, ${next.session.intensity}`}</Body>
          {fuel.steps.map((s) => <Muted key={s.when}>{`${s.when}: ${s.text}`}</Muted>)}
        </>
      ) : null}
      {raceSoon && race ? (
        <>
          <Heading>{`Race fueling: ${race.name}`}</Heading>
          <Muted>{raceCarbPlan(race.goalMin, weight)}</Muted>
          {raceFuel ? raceFuel.steps.filter((s) => s.when !== 'Day before').map((s) => <Muted key={s.when}>{`${s.when}: ${s.text}`}</Muted>) : null}
        </>
      ) : null}
      <Muted>{weight ? 'Amounts use your weight from Settings.' : `Amounts assume ${weightFromKg(70, system)} ${weightUnit(system)}. Add your weight in Settings for better numbers.`} General sports-nutrition guidance for healthy adults, not medical advice. Individual needs differ.</Muted>
    </Card>
  );
}
