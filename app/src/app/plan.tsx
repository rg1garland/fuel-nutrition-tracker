import { useState } from 'react';
import { View } from 'react-native';
import { can } from '../core/plans';
import { INTENSITIES, plannedKcal, SPORTS, WEEKDAYS, type Intensity } from '../core/trainingPlan';
import { parseNumber } from '../lib/format';
import { usePlan } from '../lib/plan';
import { useStore } from '../store';
import { Body, Btn, Card, Chip, ChipRow, Field, Heading, Muted, Screen } from '../ui/components';

export default function PlanEditor() {
  const plan = usePlan();
  const { trainingPlan, addSession, removeSession, profile } = useStore();
  const [weekday, setWeekday] = useState(0);
  const [sport, setSport] = useState<string>('Running');
  const [minutes, setMinutes] = useState('45');
  const [intensity, setIntensity] = useState<Intensity>('easy');
  const [msg, setMsg] = useState<string | null>(null);

  if (!can(plan, 'trainingImport')) {
    return (
      <Screen>
        <Card>
          <Heading>Weekly training plan</Heading>
          <Muted>Planning is part of Pro and Athlete.</Muted>
        </Card>
      </Screen>
    );
  }

  const sorted = [...trainingPlan].sort((a, b) => a.weekday - b.weekday);

  function add() {
    const m = parseNumber(minutes);
    const added = m === undefined ? null : addSession({ weekday, sport, durationMin: m, intensity });
    setMsg(added ? `Added ${WEEKDAYS[weekday]} ${sport}.` : 'Enter a duration between 5 and 600 minutes (up to 21 sessions).');
  }

  return (
    <Screen>
      <Card>
        <Heading>Add a session</Heading>
        <Muted>Your typical week. It repeats until you change it.</Muted>
        <ChipRow>{WEEKDAYS.map((d, i) => <Chip key={d} label={d} selected={weekday === i} onPress={() => setWeekday(i)} />)}</ChipRow>
        <ChipRow>{SPORTS.map((s) => <Chip key={s} label={s} selected={sport === s} onPress={() => setSport(s)} />)}</ChipRow>
        <Field label="Minutes" value={minutes} onChangeText={setMinutes} keyboardType="numeric" />
        <ChipRow>{INTENSITIES.map((i) => <Chip key={i} label={i} selected={intensity === i} onPress={() => setIntensity(i)} />)}</ChipRow>
        <Btn label="Add to plan" onPress={add} />
        {msg ? <Muted>{msg}</Muted> : null}
      </Card>
      <Card>
        <Heading>Your week</Heading>
        {sorted.length === 0 ? <Muted>Nothing planned yet.</Muted> : null}
        {sorted.map((s) => (
          <View key={s.id} style={{ gap: 6 }}>
            <Body>{`${WEEKDAYS[s.weekday]} · ${s.sport} · ${s.durationMin} min · ${s.intensity} · about ${plannedKcal(s, profile?.weightKg)} kcal`}</Body>
            <Btn label={`Remove ${WEEKDAYS[s.weekday]} ${s.sport}`} variant="secondary" onPress={() => removeSession(s.id)} />
          </View>
        ))}
        <Muted>Calorie figures are rough estimates from time and effort{profile?.weightKg ? '' : ' (add your weight in Settings for a better estimate)'}. They are not measurements or medical advice.</Muted>
      </Card>
    </Screen>
  );
}
