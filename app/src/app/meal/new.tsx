import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { defaultServing } from '../../core/foodList';
import { parseNumber } from '../../lib/format';
import { offerUndo } from '../../lib/undo';
import { useStore } from '../../store';
import { Body, Btn, Card, Field, Heading, Muted, Screen, Toggle } from '../../ui/components';

/** Makes a saved meal, or changes the one named by `edit`. */
export default function MealForm() {
  const router = useRouter();
  const { edit } = useLocalSearchParams<{ edit?: string }>();
  const { foods, meals, saveMeal, updateMeal, deleteMeal } = useStore();
  const [editing] = useState(() => (edit ? meals.find((m) => m.id === edit) : undefined));
  const [name, setName] = useState(editing?.name ?? '');
  const [picked, setPicked] = useState<Record<string, string>>(() => Object.fromEntries((editing?.items ?? []).map((i) => [i.foodId, String(i.grams)])));
  const [error, setError] = useState<string | null>(null);
  // Foods already in the meal come first, even ones since removed from lists.
  const [first] = useState(() => new Set(editing?.items.map((i) => i.foodId)));
  const list = Object.values(foods).filter((f) => !f.archived || first.has(f.id)).sort((a, b) => Number(first.has(b.id)) - Number(first.has(a.id)) || a.name.localeCompare(b.name));

  function save() {
    const items = Object.entries(picked).filter(([id]) => foods[id]).map(([foodId, g]) => ({ foodId, grams: parseNumber(g) ?? 0 }));
    if (!name.trim()) return setError('Give the meal a name.');
    if (items.length === 0) return setError('Pick at least one food.');
    if (items.some((i) => i.grams <= 0)) return setError('Every food needs an amount.');
    if (!(editing ? updateMeal(editing.id, name, items) : saveMeal(name, items))) return setError('Could not save the meal.');
    router.back();
  }

  function remove() {
    if (!editing) return;
    const index = meals.findIndex((m) => m.id === editing.id);
    const meal = meals[index];
    deleteMeal(editing.id);
    if (meal) offerUndo(`Deleted ${meal.name}.`, () => useStore.getState().restoreMeal(meal, index));
    router.back();
  }

  if (edit && !editing) return <Screen><Body>That meal is no longer saved.</Body><Btn label="Back" onPress={() => router.back()} /></Screen>;

  return (
    <Screen>
      <Stack.Screen options={{ title: editing ? 'Edit meal' : 'New meal' }} />
      <Card>
        <Field label="Meal name" value={name} onChangeText={setName} placeholder="Weekday breakfast" />
      </Card>
      <Card>
        <Heading>Foods</Heading>
        {list.length === 0 ? <Body>Log a few foods or make them favorites first, then build a meal from them.</Body> : null}
        {list.map((f) => (
          <Card key={f.id}>
            <Toggle
              label={f.name}
              value={f.id in picked}
              onChange={(on) =>
                setPicked((p) => {
                  const next = { ...p };
                  if (on) next[f.id] = String(defaultServing(f).grams);
                  else delete next[f.id];
                  return next;
                })
              }
            />
            {f.id in picked ? <Field label={`${f.basis === 'ml' ? 'Milliliters' : 'Grams'} of ${f.name}`} value={picked[f.id]} keyboardType="decimal-pad" onChangeText={(t) => setPicked((p) => ({ ...p, [f.id]: t }))} /> : null}
          </Card>
        ))}
      </Card>
      {error ? <Muted>{error}</Muted> : null}
      <Btn label={editing ? 'Save changes' : 'Save meal'} onPress={save} />
      {editing ? <Btn label="Delete this meal" variant="danger" onPress={remove} /> : null}
      {editing ? <Muted>Days you logged with this meal stay as they are.</Muted> : null}
    </Screen>
  );
}
