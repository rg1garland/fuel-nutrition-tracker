import { FuelCard } from '../../ui/FuelCard';
import { NextUpCard } from '../../ui/NextUpCard';
import { RacesCard } from '../../ui/RacesCard';
import { RecoveryCard } from '../../ui/RecoveryCard';
import { Screen } from '../../ui/components';
import { ProTeaser, usePro } from '../../ui/trainShared';
import { TrainingLog } from '../../ui/TrainingLog';
import { WeekCard } from '../../ui/WeekCard';
import { todayKey } from '../../ui/trainShared';

export default function Train() {
  const pro = usePro();
  if (!pro) {
    return (
      <Screen>
        <ProTeaser />
      </Screen>
    );
  }
  const today = todayKey();
  return (
    <Screen>
      <NextUpCard />
      <RecoveryCard />
      <FuelCard />
      <RacesCard />
      <WeekCard date={today} today={today} />
      <TrainingLog />
    </Screen>
  );
}
