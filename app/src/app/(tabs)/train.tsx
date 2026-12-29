import { useRouter } from 'expo-router';
import { FuelCard } from '../../ui/FuelCard';
import { NextUpCard } from '../../ui/NextUpCard';
import { RacesCard } from '../../ui/RacesCard';
import { RecoveryCard } from '../../ui/RecoveryCard';
import { Btn, Card, Heading, Muted, Screen } from '../../ui/components';
import { TrainingLog } from '../../ui/TrainingLog';
import { WeekBoard } from '../../ui/WeekBoard';
import { WeekCard } from '../../ui/WeekCard';
import { todayKey } from '../../ui/trainShared';
import { useStore } from '../../store';

export default function Train() {
  const router = useRouter();
  const today = todayKey();
  const empty = useStore((s) => s.trainingPlan.length === 0 && s.races.length === 0);
  return (
    <Screen>
      {empty ? (
        <Card>
          <Heading>Start here</Heading>
          <Muted>Add the sessions you do in a typical week, or a race you are working toward. Then this screen shows what is next, how recovered you are and what to eat.</Muted>
          <Btn label="Add your first training session" onPress={() => router.push('/plan')} />
          <Btn label="Add your first race" variant="secondary" onPress={() => router.push('/race')} />
        </Card>
      ) : null}
      <NextUpCard />
      <RecoveryCard />
      <FuelCard />
      <RacesCard />
      <WeekCard date={today} today={today} />
      <WeekBoard editable />
      <TrainingLog />
    </Screen>
  );
}
