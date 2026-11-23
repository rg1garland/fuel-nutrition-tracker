import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import type { Nutrients } from '../../core/nutrients';
import { parseNumber } from '../../lib/format';
import { newId } from '../../lib/ids';
import { useStore } from '../../store';
import { Btn, Card, Field, Heading, Muted, Screen } from '../../ui/components';

const FIELDS = [
  ['calories', 'Calories (kcal)'], ['protein', 'Protein (g)'], ['carbs', 'Carbs (g)'], ['fat', 'Fat (g)'],
  ['fiber', 'Fiber (g)'], ['sugar', 'Sugar (g)'], ['sodium', 'Sodium (mg)'],
] as const;

export default function NewFood() {
  const { barcode, slot, date } = useLocalSearchParams<{ barcode?: string; slot?: string; date?: string }>();
  const router = useRouter();
  const upsertFood = useStore((s) => s.upsertFood);
  const [name, setName] = useState('');
  const [serving, setServing] = useState('100');
  const [vals, setVals] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  function save() {
    const size = parseNumber(serving);
    if (!name.trim()) return setError('Give the food a name.');
    if (!size || size <= 0 || size > 5000) return setError('Serving size must be between 1 and 5,000 grams.');
    const per100g: Nutrients = {};
    for (const [k] of FIELDS) {
      const raw = vals[k];
      if (raw === undefined || raw.trim() === '') continue;
      const v = parseNumber(raw);
      if (v === undefined || v < 0) return setError('Nutrition amounts must be zero or more.');
      per100g[k] = Math.round((v / size) * 100 * 1000) / 1000;
    }
    if (per100g.calories === undefined) return setError('Enter at least the calories.');
    const id = `custom:${newId()}`;
    upsertFood({
      id, source: 'custom', name: name.trim(), ...(barcode ? { barcode: String(barcode) } : {}),
      servings: [{ label: '100 g', grams: 100 }, { label: `1 serving (${size} g)`, grams: size }], per100g,
    });
    router.replace({ pathname: '/food/[id]', params: { id, ...(slot ? { slot: String(slot) } : {}), ...(date ? { date: String(date) } : {}) } });
  }

  return (
    <Screen>
      <Card>
        <Heading>About this food</Heading>
        <Field label="Name" value={name} onChangeText={setName} placeholder="Chicken rice bowl" />
        <Field label="Serving size (g)" value={serving} onChangeText={setServing} keyboardType="decimal-pad" />
        {barcode ? <Muted>{`Barcode ${barcode} will be saved with it.`}</Muted> : null}
      </Card>
      <Card>
        <Heading>Nutrition per serving</Heading>
        {FIELDS.map(([k, label]) => (
          <Field key={k} label={label} value={vals[k] ?? ''} onChangeText={(t) => setVals((v) => ({ ...v, [k]: t }))} keyboardType="decimal-pad" />
        ))}
      </Card>
      {error ? <Muted>{error}</Muted> : null}
      <Btn label="Save food" onPress={save} />
    </Screen>
  );
}
