import { useRouter } from 'expo-router';
import { useState } from 'react';
import { parseNumber } from '../../lib/format';
import { useStore } from '../../store';
import { Body, Btn, Card, Field, Heading, Muted, Screen, Toggle } from '../../ui/components';

export default function NewMeal() {
  const router = useRouter();
  const { foods, saveMeal } = useStore();
  const [name, setName] = useState('');
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const list = Object.values(foods).sort((a, b) => a.name.localeCompare(b.name));

  function save() {
    const items = Object.entries(picked).map(([foodId, g]) => ({ foodId, grams: parseNumber(g) ?? 0 }));
    if (!name.trim()) return setError('Give the meal a name.');
    if (items.length === 0) return setError('Pick at least one food.');
    if (items.some((i) => i.grams <= 0)) return setError('Every food needs an amount in grams.');
    if (!saveMeal(name, items)) return setError('Could not save the meal.');
    router.back();
  }

  return (
    <Screen>
      <Card>
        <Field label="Meal name" value={name} onChangeText={setName} placeholder="Weekday breakfast" />
      </Card>
      <Card>
        <Heading>Foods</Heading>
        {list.length === 0 ? <Body>Log or open a few foods first, then build a meal from them.</Body> : null}
        {list.map((f) => (
          <Card key={f.id}>
            <Toggle
              label={f.name}
              value={f.id in picked}
              onChange={(on) =>
                setPicked((p) => {
                  const next = { ...p };
                  if (on) next[f.id] = String(f.servings[1]?.grams ?? 100);
                  else delete next[f.id];
                  return next;
                })
              }
            />
            {f.id in picked ? <Field label={`Grams of ${f.name}`} value={picked[f.id]} keyboardType="decimal-pad" onChangeText={(t) => setPicked((p) => ({ ...p, [f.id]: t }))} /> : null}
          </Card>
        ))}
      </Card>
      {error ? <Muted>{error}</Muted> : null}
      <Btn label="Save meal" onPress={save} />
    </Screen>
  );
}
