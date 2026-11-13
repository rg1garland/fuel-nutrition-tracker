import { useMemo } from 'react';
import { FEELINGS, recoveryStatus } from '../core/recovery';
import { upNext } from '../core/upNext';
import { useStore } from '../store';
import { Body, Card, Chip, ChipRow, Heading, Muted } from './components';
import { dayLabel, todayKey } from './trainShared';

const when = (ms: number) => new Date(ms).toLocaleString([], { weekday: 'short', hour: 'numeric' });

export function RecoveryCard() {
  const { workouts, profile, checkIns, setCheckIn, trainingPlan, races } = useStore();
  const today = todayKey();
  const checkIn = checkIns.find((c) => c.date === today) ?? null;
  const minute = Math.floor(Date.now() / 60000);
  const now = minute * 60000;
  const r = useMemo(() => recoveryStatus(workouts, now, profile?.weightKg, checkIn), [workouts, profile?.weightKg, checkIn, now]);
  // Will the next non-easy session land before recovery is done? Sessions are assumed to start at 8 AM.
  const heads = useMemo(() => {
    const next = upNext(trainingPlan, races, workouts, today, profile?.weightKg).upcoming.find((x) => x.session.intensity !== 'easy');
    if (!next) return null;
    const [y, m, d] = next.date.split('-').map(Number);
    const start = new Date(y, m - 1, d, 8).getTime();
    if (start <= now) return null;
    const left = recoveryStatus(workouts, start, profile?.weightKg, next.date === today ? checkIn : null).hoursLeft;
    return left > 6 ? `You may still be recovering for ${next.session.sport} ${dayLabel(next.date, today).toLowerCase()} (about ${left} hours left by then). Consider keeping it easier.` : null;
  }, [trainingPlan, races, workouts, today, profile?.weightKg, checkIn, now]);

  return (
    <Card>
      <Heading>Recovery</Heading>
      <Body>{r.message}</Body>
      {r.readyAt && r.hoursLeft > 0 ? <Muted>{`Estimated fully recovered around ${when(r.readyAt)}.`}</Muted> : null}
      {heads ? <Body>{heads}</Body> : null}
      <Muted>How do you feel today?</Muted>
      <ChipRow>
        {FEELINGS.map((f) => <Chip key={f.value} label={f.label} selected={checkIn?.feeling === f.value} onPress={() => setCheckIn(today, f.value)} />)}
      </ChipRow>
      {r.caution ? <Body>{r.caution}</Body> : null}
      <Muted>An estimate from your imported workouts and how you feel, not a measurement and not medical advice. Heart-rate, sleep and recovery data from a watch could make it better once device connections exist.</Muted>
    </Card>
  );
}
