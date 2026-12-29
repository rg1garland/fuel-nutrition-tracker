import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { foodWarnings } from '../../core/foodCheck';
import { NUTRIENT_BY_KEY, type NutrientKey, type Nutrients } from '../../core/nutrients';
import type { Food } from '../../core/types';
import { parseNumber } from '../../lib/format';
import { newId } from '../../lib/ids';
import { useStore } from '../../store';
import { Btn, Card, Field, Heading, Muted, Screen } from '../../ui/components';

const FIELDS: NutrientKey[] = ['calories', 'protein', 'carbs', 'fat', 'fiber', 'sugar', 'saturatedFat', 'cholesterol', 'sodium', 'potassium', 'calcium', 'iron', 'vitaminD'];

/** The food as it was typed in: its own serving size, and the amounts in one serving. */
function toForm(food: Food | undefined) {
  const size = (food?.servings.find((s) => s.label.startsWith('1 serving')) ?? food?.servings[0])?.grams ?? 100;
  const vals: Record<string, string> = {};
  for (const k of FIELDS) {
    const v = food?.per100g[k];
    if (v !== undefined) vals[k] = String(Math.round(v * size) / 100);
  }
  return { name: food?.name ?? '', serving: String(size), vals };
}

export default function NewFood() {
  const { barcode, slot, date, edit } = useLocalSearchParams<{ barcode?: string; slot?: string; date?: string; edit?: string }>();
  const router = useRouter();
  const upsertFood = useStore((s) => s.upsertFood);
  const saved = useStore((s) => (edit ? s.foods[String(edit)] : undefined));
  const editing = saved?.source === 'custom' ? saved : undefined;
  const [start] = useState(() => toForm(editing));
  const [name, setName] = useState(start.name);
  const [serving, setServing] = useState(start.serving);
  const [vals, setVals] = useState<Record<string, string>>(start.vals);
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const code = editing?.barcode ?? (barcode ? String(barcode) : undefined);

  /** Any change means the numbers must be checked again. */
  const change = (apply: () => void) => { apply(); setWarnings([]); setError(null); };

  function save(anyway: boolean) {
    const size = parseNumber(serving);
    if (!name.trim()) return setError('Give the food a name.');
    if (!size || size <= 0 || size > 5000) return setError('Serving size must be between 1 and 5,000 grams.');
    const per100g: Nutrients = {};
    for (const k of FIELDS) {
      const raw = vals[k];
      if (raw === undefined || raw.trim() === '') continue;
      const v = parseNumber(raw);
      if (v === undefined || v < 0) return setError('Nutrition amounts must be zero or more.');
      // The form shows rounded amounts, so an untouched one keeps its exact value.
      const same = editing && serving === start.serving && raw === start.vals[k];
      per100g[k] = same ? editing.per100g[k] : Math.round((v / size) * 100 * 1000) / 1000;
    }
    if (per100g.calories === undefined) return setError('Enter at least the calories.');
    const found = foodWarnings(per100g, size);
    if (found.length > 0 && !anyway) return setWarnings(found);
    const id = editing?.id ?? `custom:${newId()}`;
    upsertFood({
      ...editing, id, source: 'custom', name: name.trim(), ...(code ? { barcode: code } : {}),
      servings: [{ label: '100 g', grams: 100 }, { label: `1 serving (${size} g)`, grams: size }], per100g,
    });
    if (editing) return router.back();
    router.replace({ pathname: '/food/[id]', params: { id, ...(slot ? { slot: String(slot) } : {}), ...(date ? { date: String(date) } : {}) } });
  }

  if (edit && !editing) return <Screen><Muted>That food is not saved on this device.</Muted><Btn label="Back" onPress={() => router.back()} /></Screen>;

  return (
    <Screen>
      <Stack.Screen options={{ title: editing ? 'Edit food' : 'Custom food' }} />
      <Card>
        <Heading>About this food</Heading>
        <Field label="Name" value={name} onChangeText={(t) => change(() => setName(t))} placeholder="Chicken rice bowl" />
        <Field label="Serving size (g)" value={serving} onChangeText={(t) => change(() => setServing(t))} keyboardType="decimal-pad" />
        {code ? <Muted>{`Barcode ${code} ${editing ? 'is' : 'will be'} saved with it.`}</Muted> : null}
        {editing ? <Muted>Days you already logged keep the numbers they were logged with.</Muted> : null}
      </Card>
      <Card>
        <Heading>Nutrition per serving</Heading>
        <Muted>Leave a box empty if the label does not list it. Empty means unknown, not zero.</Muted>
        {FIELDS.map((k) => (
          <Field key={k} label={`${NUTRIENT_BY_KEY[k].label} (${NUTRIENT_BY_KEY[k].unit})`} value={vals[k] ?? ''} onChangeText={(t) => change(() => setVals((v) => ({ ...v, [k]: t })))} keyboardType="decimal-pad" />
        ))}
      </Card>
      {error ? <Muted>{error}</Muted> : null}
      {warnings.length > 0 ? (
        <Card>
          <Heading>Check these numbers</Heading>
          {warnings.map((w) => <Muted key={w}>{w}</Muted>)}
          <Btn label="Save anyway" variant="secondary" onPress={() => save(true)} />
        </Card>
      ) : null}
      <Btn label={editing ? 'Save changes' : 'Save food'} onPress={() => save(false)} />
    </Screen>
  );
}
