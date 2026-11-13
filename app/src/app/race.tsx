import { useRouter } from 'expo-router';
import { useState } from 'react';
import { addDays, dateKey } from '../core/calc';
import { isValidDateKey } from '../core/races';
import { parseNumber } from '../lib/format';
import { useStore } from '../store';
import { Btn, Card, Chip, ChipRow, Field, Heading, Muted, Screen } from '../ui/components';
import { ProTeaser, usePro } from '../ui/trainShared';

const SPORTS = ['Running', 'Cycling', 'Swimming', 'Triathlon', 'Walking', 'Other'];

export default function RaceEditor() {
  const router = useRouter();
  const pro = usePro();
  const addRace = useStore((s) => s.addRace);
  const [name, setName] = useState('');
  const [date, setDate] = useState('');
  const [sport, setSport] = useState('Running');
  const [goal, setGoal] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const today = dateKey(new Date());

  if (!pro) {
    return (
      <Screen>
        <ProTeaser />
      </Screen>
    );
  }

  function save() {
    if (!name.trim()) return setMsg('Give the race a name.');
    if (!isValidDateKey(date)) return setMsg('Enter the date as YYYY-MM-DD, for example 2027-03-20, or use a shortcut below.');
    if (date < today) return setMsg('That date has already passed.');
    const g = goal.trim() ? parseNumber(goal) : undefined;
    if (goal.trim() && (g === undefined || g < 5 || g > 5000)) return setMsg('Goal time is in minutes, 5 to 5000. For 2 hours enter 120.');
    const added = addRace({ name, date, sport, ...(g !== undefined ? { goalMin: Math.round(g) } : {}) });
    if (!added) return setMsg('Could not save. You can keep up to 20 races.');
    router.back();
  }

  return (
    <Screen>
      <Card>
        <Heading>Add a race</Heading>
        <Field label="Race name" value={name} onChangeText={setName} maxLength={60} />
        <Field label="Date (YYYY-MM-DD)" value={date} onChangeText={setDate} autoCapitalize="none" keyboardType="numbers-and-punctuation" />
        <ChipRow>
          {[4, 8, 12, 16].map((w) => <Chip key={w} label={`In ${w} weeks`} selected={date === addDays(today, w * 7)} onPress={() => setDate(addDays(today, w * 7))} />)}
        </ChipRow>
        <ChipRow>{SPORTS.map((s) => <Chip key={s} label={s} selected={sport === s} onPress={() => setSport(s)} />)}</ChipRow>
        <Field label="Goal finish time in minutes (optional)" value={goal} onChangeText={setGoal} keyboardType="numeric" />
        <Muted>Your goal time is used to compare it with your longest recent session and to plan race-day food.</Muted>
        <Btn label="Save race" onPress={save} />
        {msg ? <Muted>{msg}</Muted> : null}
      </Card>
    </Screen>
  );
}
