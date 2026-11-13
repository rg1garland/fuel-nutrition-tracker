import { useState } from 'react';
import { ACTIVITY_LABELS, isValidProfile, type Activity, type Goal, type Profile, type Sex } from '../../core/dailyValues';
import { MICRO_KEYS, NUTRIENT_BY_KEY } from '../../core/nutrients';
import { MAX_PRIORITY } from '../../core/plans';
import { parseNumber } from '../../lib/format';
import { useStore } from '../../store';
import { AccountCard } from '../../ui/AccountCard';
import { ConsentCard } from '../../ui/ConsentCard';
import { PlanCard } from '../../ui/PlanCard';
import { Body, Btn, Card, Chip, ChipRow, Field, Heading, Muted, Screen, Toggle } from '../../ui/components';
import { useThemePreference } from '../../ui/theme';

const text = (n: number | undefined) => (n === undefined ? '' : String(n));

export default function Settings() {
  const { targets, profile, priorityNutrients, setTargets, setProfile, applyProfileTargets, setPriorityNutrients, resetAll } = useStore();
  const themePref = useThemePreference((s) => s.preference);
  const setThemePref = useThemePreference((s) => s.setPreference);

  const [sex, setSex] = useState<Sex | undefined>(profile?.sex);
  const [age, setAge] = useState(text(profile?.age));
  const [weight, setWeight] = useState(text(profile?.weightKg));
  const [height, setHeight] = useState(text(profile?.heightCm));
  const [activity, setActivity] = useState<Activity | undefined>(profile?.activity);
  const [goal, setGoal] = useState<Goal | undefined>(profile?.goal);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);

  const [t, setT] = useState({ calories: String(targets.calories), protein: String(targets.protein), carbs: String(targets.carbs), fat: String(targets.fat) });
  const [targetMsg, setTargetMsg] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  function saveProfile() {
    const p: Partial<Profile> = { sex, age: parseNumber(age), weightKg: parseNumber(weight), heightCm: parseNumber(height), activity, goal };
    if (!isValidProfile(p)) return setProfileMsg('Fill in every field. Age 14 to 110, weight 30 to 400 kg, height 120 to 250 cm.');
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
        <Heading>About you</Heading>
        <Muted>Optional. Used only to estimate daily targets and the vitamin and mineral amounts shown on Today. These are general estimates, not medical advice. Pregnancy and breastfeeding are not covered.</Muted>
        <Heading>Sex</Heading>
        <ChipRow>
          <Chip label="Female" selected={sex === 'female'} onPress={() => setSex('female')} />
          <Chip label="Male" selected={sex === 'male'} onPress={() => setSex('male')} />
        </ChipRow>
        <Field label="Age" value={age} onChangeText={setAge} keyboardType="number-pad" />
        <Field label="Weight (kg)" value={weight} onChangeText={setWeight} keyboardType="decimal-pad" />
        <Field label="Height (cm)" value={height} onChangeText={setHeight} keyboardType="decimal-pad" />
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

      <Card>
        <Heading>Your data</Heading>
        <Body>Your data is stored on this device, and synced to your account if you have one.</Body>
        {confirmReset ? (
          <>
            <Muted>This deletes your log, foods, meals and settings from this device.</Muted>
            <Btn label="Yes, delete everything" variant="danger" onPress={() => { resetAll(); setConfirmReset(false); }} />
            <Btn label="Cancel" variant="secondary" onPress={() => setConfirmReset(false)} />
          </>
        ) : (
          <Btn label="Delete all my data" variant="danger" onPress={() => setConfirmReset(true)} />
        )}
      </Card>
    </Screen>
  );
}
