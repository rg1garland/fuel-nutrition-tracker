import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';
import { daysBetween, nextRace, phaseFor } from '../core/races';
import { raceGoalLines, trainingSummary } from '../core/raceProgress';
import { useStore } from '../store';
import { Body, Btn, Card, Heading, Muted } from './components';
import { todayKey } from './trainShared';

const countdown = (d: number) => (d === 0 ? 'today' : d > 0 ? `in ${d} day${d === 1 ? '' : 's'} (${d >= 14 ? `${Math.round(d / 7)} weeks` : `${d} days`})` : `${-d} day${d === -1 ? '' : 's'} ago`);

export function RacesCard() {
  const router = useRouter();
  const { races, removeRace, trainingPlan, workouts, profile } = useStore();
  const today = todayKey();
  const sorted = useMemo(() => [...races].filter((r) => daysBetween(today, r.date) >= -7).sort((a, b) => a.date.localeCompare(b.date)), [races, today]);
  const focus = nextRace(races, today);
  const summary = useMemo(() => trainingSummary(trainingPlan, workouts, today, 28, profile?.weightKg), [trainingPlan, workouts, today, profile?.weightKg]);

  return (
    <Card>
      <Heading>Races</Heading>
      {sorted.length === 0 ? <Muted>No races yet. Add one and the app will plan your taper, recovery and race-day food around it.</Muted> : null}
      {sorted.map((r) => {
        const d = daysBetween(today, r.date);
        const isFocus = focus?.id === r.id;
        const phase = phaseFor(today, r.date);
        return (
          <View key={r.id} style={{ gap: 4 }}>
            <Body>{`${r.name} · ${r.sport} · ${r.date}`}</Body>
            <Muted>{`${countdown(d)}${r.goalMin ? ` · goal ${Math.floor(r.goalMin / 60)}:${String(r.goalMin % 60).padStart(2, '0')}` : ''}${isFocus && phase.name !== 'base' ? ` · ${phase.label}` : ''}`}</Muted>
            {isFocus ? raceGoalLines(r, summary, today).map((l) => <Muted key={l.text}>{`${l.tone === 'good' ? '✓ ' : ''}${l.text}`}</Muted>) : null}
            <Btn label={`Remove ${r.name}`} variant="secondary" onPress={() => removeRace(r.id)} />
          </View>
        );
      })}
      <Btn label="Add a race" onPress={() => router.push('/race')} />
    </Card>
  );
}
