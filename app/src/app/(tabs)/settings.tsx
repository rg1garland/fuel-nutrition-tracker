import { useState } from 'react';
import { ACTIVITY_LABELS, isValidProfile, type Activity, type Goal, type Profile, type Sex } from '../../core/dailyValues';
import { MICRO_KEYS, NUTRIENT_BY_KEY } from '../../core/nutrients';
import { MAX_PRIORITY } from '../../core/plans';
import { heightFromCm, heightToCm, heightUnit, profileRanges, weightFromKg, weightToKg, weightUnit, type UnitSystem } from '../../core/units';
import { parseNumber } from '../../lib/format';
import { useUnits } from '../../lib/units';
import { useStore } from '../../store';
import { AccountCard } from '../../ui/AccountCard';
import { ConsentCard } from '../../ui/ConsentCard';
import { PlanCard } from '../../ui/PlanCard';
import { Body, Btn, Card, Chip, ChipRow, Field, Heading, Muted, Screen, Toggle } from '../../ui/components';
import { useAccount } from '../../sync';
import { useThemePreference } from '../../ui/theme';

const text = (n: number | undefined) => (n === undefined ? '' : String(n));

/** Starts the forms over when this device's data is cleared, so old numbers do not linger in them. */
export default function Settings() {
  return <SettingsForm key={useAccount((s) => s.clears)} />;
}

function DataCard() {
  const { token, otherOwner, clearDevice, deleteEverywhere } = useAccount();
  const [confirm, setConfirm] = useState<'device' | 'everywhere' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(`Nothing was deleted from this device. ${e instanceof Error ? e.message : 'Try again.'}`);
      setBusy(false);
    }
  }
  // Until it is settled whose data this is, the account card is the place to decide.
  if (otherOwner) return null;
  return (
    <Card>
      <Heading>Your data</Heading>
      <Body>{token ? 'Your log is on this device and in your account. Grocery lists are on this device only.' : 'Your data is stored on this device only.'}</Body>
      {confirm === 'device' ? (
        <>
          <Muted>{token ? 'This removes everything from this device and signs you out. Your account keeps its copy, so signing in again brings your log back. Grocery lists and changes that have not synced yet are lost.' : 'This deletes your log, foods, meals, grocery list and settings from this device. It cannot be undone.'}</Muted>
          <Btn label="Yes, clear this device" variant="danger" disabled={busy} onPress={() => void run(clearDevice)} />
          <Btn label="Cancel" variant="secondary" disabled={busy} onPress={() => setConfirm(null)} />
        </>
      ) : confirm === 'everywhere' ? (
        <>
          <Muted>This deletes your log, foods, meals, training and targets from your account, this device, and your other devices when they next sync. It cannot be undone. Your account itself stays.</Muted>
          <Btn label="Yes, delete everywhere" variant="danger" disabled={busy} onPress={() => void run(deleteEverywhere)} />
          <Btn label="Cancel" variant="secondary" disabled={busy} onPress={() => setConfirm(null)} />
        </>
      ) : (
        <>
          <Btn label="Clear this device" variant="danger" onPress={() => { setError(null); setConfirm('device'); }} />
          {token ? <Btn label="Delete my data everywhere" variant="danger" onPress={() => { setError(null); setConfirm('everywhere'); }} /> : null}
        </>
      )}
      {error ? <Muted>{error}</Muted> : null}
    </Card>
  );
}

function SettingsForm() {
  const { targets, profile, priorityNutrients, setTargets, setProfile, applyProfileTargets, setPriorityNutrients } = useStore();
  const themePref = useThemePreference((s) => s.preference);
  const setThemePref = useThemePreference((s) => s.setPreference);

  const [sex, setSex] = useState<Sex | undefined>(profile?.sex);
  const [age, setAge] = useState(text(profile?.age));
  const system = useUnits((s) => s.system);
  const setSystem = useUnits((s) => s.setSystem);
  const [weight, setWeight] = useState(profile ? text(weightFromKg(profile.weightKg, system)) : '');
  const [height, setHeight] = useState(profile ? text(heightFromCm(profile.heightCm, system)) : '');
  // Exact metric values behind the two fields, so switching systems back and forth never drifts (68 kg would otherwise come back as 149.9 lb).
  const [weightKg, setWeightKg] = useState<number | undefined>(profile?.weightKg);
  const [heightCm, setHeightCm] = useState<number | undefined>(profile?.heightCm);
  const [activity, setActivity] = useState<Activity | undefined>(profile?.activity);
  const [goal, setGoal] = useState<Goal | undefined>(profile?.goal);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);

  const [t, setT] = useState({ calories: String(targets.calories), protein: String(targets.protein), carbs: String(targets.carbs), fat: String(targets.fat) });
  const [targetMsg, setTargetMsg] = useState<string | null>(null);

  /** Switching systems converts what is already typed, so nothing has to be re-entered. */
  function changeSystem(next: UnitSystem) {
    if (next === system) return;
    if (weightKg !== undefined) setWeight(text(weightFromKg(weightKg, next)));
    if (heightCm !== undefined) setHeight(text(heightFromCm(heightCm, next)));
    setSystem(next);
  }

  function saveProfile() {
    const p: Partial<Profile> = { sex, age: parseNumber(age), weightKg, heightCm, activity, goal };
    const range = profileRanges(system);
    if (!isValidProfile(p)) return setProfileMsg(`Fill in every field. Age 14 to 110, weight ${range.weight[0]} to ${range.weight[1]} ${weightUnit(system)}, height ${range.height[0]} to ${range.height[1]} ${heightUnit(system)}.`);
    setProfile(p);
    applyProfileTargets();
    const next = useStore.getState().targets;
    setT({ calories: String(next.calories), protein: String(next.protein), carbs: String(next.carbs), fat: String(next.fat) });
    setProfileMsg(`Saved. Your daily targets are now ${next.calories} kcal, ${next.protein} g protein, ${next.carbs} g carbs and ${next.fat} g fat.`);
  }

  function saveTargets() {
    const v = { calories: parseNumber(t.calories), protein: parseNumber(t.protein), carbs: parseNumber(t.carbs), fat: parseNumber(t.fat) };
    if (Object.values(v).some((x) => x === undefined || x <= 0 || x > 10000)) return setTargetMsg('Enter a positive number for each target.');
    setTargets(v as typeof targets);
    setTargetMsg('Targets saved.');
  }

  return (
    <Screen>
      <AccountCard />
      <ConsentCard />
      <PlanCard />
      <Card>
        <Heading>Measuring system</Heading>
        <ChipRow>
          <Chip label="US (lb, in, oz, mi)" selected={system === 'us'} onPress={() => changeSystem('us')} />
          <Chip label="Metric (kg, cm, g, km)" selected={system === 'metric'} onPress={() => changeSystem('metric')} />
        </ChipRow>
        <Muted>Changes how weight, height, food amounts and distances are shown and typed. Your calorie and nutrient numbers do not change. This choice is kept on this device only.</Muted>
      </Card>

      <Card>
        <Heading>About you</Heading>
        <Muted>Optional. Used only to estimate daily targets and the vitamin and mineral amounts shown on Today. These are general estimates, not medical advice. Pregnancy and breastfeeding are not covered.</Muted>
        <Heading>Sex</Heading>
        <ChipRow>
          <Chip label="Female" selected={sex === 'female'} onPress={() => setSex('female')} />
          <Chip label="Male" selected={sex === 'male'} onPress={() => setSex('male')} />
        </ChipRow>
        <Field label="Age" value={age} onChangeText={setAge} keyboardType="number-pad" />
        <Field label={`Weight (${weightUnit(system)})`} value={weight} onChangeText={(t) => { setWeight(t); const n = parseNumber(t); setWeightKg(n === undefined ? undefined : weightToKg(n, system)); }} keyboardType="decimal-pad" />
        <Field label={`Height (${heightUnit(system)})`} value={height} onChangeText={(t) => { setHeight(t); const n = parseNumber(t); setHeightCm(n === undefined ? undefined : heightToCm(n, system)); }} keyboardType="decimal-pad" />
        <Heading>Activity</Heading>
        <ChipRow>
          {(Object.keys(ACTIVITY_LABELS) as Activity[]).map((a) => <Chip key={a} label={ACTIVITY_LABELS[a]} selected={activity === a} onPress={() => setActivity(a)} />)}
        </ChipRow>
        <Heading>Goal</Heading>
        <ChipRow>
          <Chip label="Lose weight" selected={goal === 'lose'} onPress={() => setGoal('lose')} />
          <Chip label="Maintain" selected={goal === 'maintain'} onPress={() => setGoal('maintain')} />
          <Chip label="Gain weight" selected={goal === 'gain'} onPress={() => setGoal('gain')} />
        </ChipRow>
        <Btn label="Save and set my targets" onPress={saveProfile} />
        {profileMsg ? <Muted>{profileMsg}</Muted> : null}
        {profile ? <Btn label="Remove my details" variant="secondary" onPress={() => { setProfile(null); setProfileMsg('Details removed. Vitamin and mineral amounts use standard daily values again.'); }} /> : null}
      </Card>

      <Card>
        <Heading>Daily targets</Heading>
        <Field label="Calories (kcal)" value={t.calories} onChangeText={(v) => setT({ ...t, calories: v })} keyboardType="number-pad" />
        <Field label="Protein (g)" value={t.protein} onChangeText={(v) => setT({ ...t, protein: v })} keyboardType="number-pad" />
        <Field label="Carbs (g)" value={t.carbs} onChangeText={(v) => setT({ ...t, carbs: v })} keyboardType="number-pad" />
        <Field label="Fat (g)" value={t.fat} onChangeText={(v) => setT({ ...t, fat: v })} keyboardType="number-pad" />
        <Btn label="Save targets" variant="secondary" onPress={saveTargets} />
        {targetMsg ? <Muted>{targetMsg}</Muted> : null}
      </Card>

      <Card>
        <Heading>Appearance</Heading>
        <ChipRow>
          <Chip label="System" selected={themePref === 'system'} onPress={() => setThemePref('system')} />
          <Chip label="Light" selected={themePref === 'light'} onPress={() => setThemePref('light')} />
          <Chip label="Dark" selected={themePref === 'dark'} onPress={() => setThemePref('dark')} />
        </ChipRow>
        <Muted>System follows your phone or browser setting. This choice is kept on this device only.</Muted>
      </Card>

      <Card>
        <Heading>Nutrients I watch</Heading>
        <Muted>{`Pick up to ${MAX_PRIORITY}. They show first on Today, on every plan.`}</Muted>
        {MICRO_KEYS.map((k) => {
          const on = priorityNutrients.includes(k);
          return (
            <Toggle
              key={k}
              label={NUTRIENT_BY_KEY[k].label}
              value={on}
              disabled={!on && priorityNutrients.length >= MAX_PRIORITY}
              onChange={(v) => setPriorityNutrients(v ? [...priorityNutrients, k] : priorityNutrients.filter((x) => x !== k))}
            />
          );
        })}
      </Card>

      <DataCard />
    </Screen>
  );
}
