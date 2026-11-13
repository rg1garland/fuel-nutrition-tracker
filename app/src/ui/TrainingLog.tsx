import * as DocumentPicker from 'expo-document-picker';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { addDays } from '../core/calc';
import { parseWorkoutFile } from '../core/workouts';
import { useStore } from '../store';
import { Body, Btn, Card, Heading, Muted } from './components';
import { dayLabel, todayKey } from './trainShared';

const km = (m?: number) => (m ? ` · ${(m / 1000).toFixed(1)} km` : '');

/** Recent workouts, plus import of .fit and .tcx files. */
export function TrainingLog() {
  const { workouts, addWorkouts, removeWorkout } = useStore();
  const today = todayKey();
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const recent = useMemo(() => workouts.filter((w) => w.date >= addDays(today, -13)).sort((a, b) => b.startedAt - a.startedAt), [workouts, today]);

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
          <Body>{`${dayLabel(w.date, today)}: ${w.sport} · ${Math.round(w.durationSec / 60)} min${km(w.distanceM)}${w.calories ? ` · ${w.calories} kcal` : ''}`}</Body>
          <Btn label={`Remove ${w.sport} workout`} variant="secondary" onPress={() => removeWorkout(w.id)} />
        </View>
      ))}
      <Btn label="Import .fit or .tcx file" onPress={pick} disabled={busy} />
      <Muted>Only the summary (date, type, time, distance, calories) is kept. The file itself is discarded.</Muted>
      {msg ? <Body>{msg}</Body> : null}
    </Card>
  );
}
