import * as DocumentPicker from 'expo-document-picker';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { addDays } from '../core/calc';
import { parseWorkoutFile } from '../core/workouts';
import { useStore } from '../store';
import { fmtDistance } from '../core/units';
import { parseNumber } from '../lib/format';
import { useUnits } from '../lib/units';
import { newId } from '../lib/ids';
import { Body, Btn, Card, Chip, ChipRow, Field, Heading, Muted } from './components';
import { dayLabel, ProTeaser, todayKey, usePro } from './trainShared';

const LOG_SPORTS = ['Running', 'Cycling', 'Swimming', 'Walking', 'Hiking', 'Strength', 'Other'];


/** Recent workouts, plus import of .fit and .tcx files. */
export function TrainingLog() {
  const { workouts, addWorkouts, removeWorkout } = useStore();
  const today = todayKey();
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const pro = usePro();
  const system = useUnits((s) => s.system);
  const [sport, setSport] = useState('Running');
  const [minutes, setMinutes] = useState('45');
  const recent = useMemo(() => workouts.filter((w) => w.date >= addDays(today, -13)).sort((a, b) => b.startedAt - a.startedAt), [workouts, today]);

  function logByHand() {
    const m = parseNumber(minutes);
    if (m === undefined || m < 5 || m > 600) return setMsg('Enter a duration between 5 and 600 minutes.');
    const now = Date.now();
    const added = addWorkouts([{ id: `w:hand:${newId()}`, date: today, startedAt: now, sport, durationSec: Math.round(m * 60) }]);
    setMsg(added ? `Logged ${Math.round(m)} minutes of ${sport.toLowerCase()} for today.` : 'Could not save that workout.');
  }

  async function pick() {
    setBusy(true);
    setMsg(null);
    try {
      const res = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true, multiple: true });
      if (res.canceled) return;
      let added = 0;
      let problem: string | null = null;
      for (const asset of res.assets) {
        const parsed = parseWorkoutFile(new Uint8Array(await (await fetch(asset.uri)).arrayBuffer()));
        if (parsed.ok) added += addWorkouts(parsed.workouts);
        else problem = parsed.error;
      }
      setMsg(added > 0 ? `Added ${added} workout${added > 1 ? 's' : ''}.` : (problem ?? 'Those workouts were already imported.'));
    } catch {
      setMsg('Could not read that file. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <Heading>Workouts</Heading>
      {recent.length === 0 ? <Muted>No workouts in the last two weeks.</Muted> : null}
      {recent.map((w) => (
        <View key={w.id} style={{ gap: 6 }}>
          <Body>{`${dayLabel(w.date, today)}: ${w.sport} · ${Math.round(w.durationSec / 60)} min${w.distanceM ? ` · ${fmtDistance(w.distanceM, system)}` : ''}${w.calories ? ` · ${w.calories} kcal` : ''}`}</Body>
          <Btn label={`Remove ${w.sport} workout`} variant="secondary" onPress={() => removeWorkout(w.id)} />
        </View>
      ))}
      <Heading>Log a workout you did today</Heading>
      <ChipRow>{LOG_SPORTS.map((s) => <Chip key={s} label={s} selected={sport === s} onPress={() => setSport(s)} />)}</ChipRow>
      <Field label="Workout minutes" value={minutes} onChangeText={setMinutes} keyboardType="numeric" />
      <Btn label="Log workout" onPress={logByHand} />
      {pro ? (
        <>
          <Btn label="Import .fit or .tcx file" variant="secondary" onPress={pick} disabled={busy} />
          <Muted>Only the summary (date, type, time, distance, calories) is kept. The file itself is discarded.</Muted>
        </>
      ) : (
        <ProTeaser />
      )}
      {msg ? <Body>{msg}</Body> : null}
    </Card>
  );
}
