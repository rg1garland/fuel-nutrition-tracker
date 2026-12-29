import { useRouter } from 'expo-router';
import { daysBetween, nextRace, phaseFor } from '../core/races';
import { useStore } from '../store';
import { Body, Card, Heading, Muted } from './components';
import { Pressable } from 'react-native';
import { todayKey } from './trainShared';

export function RaceReminder() {
  const router = useRouter();
  const races = useStore((s) => s.races);
  const today = todayKey();
  const race = nextRace(races, today);
  if (!race) return null;

  const days = daysBetween(today, race.date);
  const countdown = days === 0 ? 'Race day' : days < 0 ? `${-days} days since race` : `${days} days to go`;
  const phase = phaseFor(today, race.date);

  return (
    <Pressable
      role="button"
      accessibilityLabel={`Next race: ${race.name}, ${countdown}, ${phase.label}`}
      onPress={() => router.push('/train')}
    >
      <Card>
        <Muted>NEXT RACE</Muted>
        <Heading>{race.name}</Heading>
        <Body>{countdown}</Body>
        <Muted>{phase.label}</Muted>
      </Card>
    </Pressable>
  );
}
