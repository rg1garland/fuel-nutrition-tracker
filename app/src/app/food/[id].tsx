import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { nutrientsForGrams } from '../../core/calc';
import { MACRO_KEYS, NUTRIENT_BY_KEY, MICRO_KEYS } from '../../core/nutrients';
import { MEAL_SLOTS, type MealSlot } from '../../core/types';
import { fmt, parseNumber, slotForHour, SLOT_LABEL } from '../../lib/format';
import { useStore } from '../../store';
import { Body, Btn, Card, Chip, ChipRow, Field, Heading, Muted, Row, Screen, Title } from '../../ui/components';

export default function FoodDetail() {
  const { id, entry: entryId } = useLocalSearchParams<{ id: string; entry?: string }>();
  const router = useRouter();
  const { foods, entries, favorites, logFood, updateEntry, removeEntry, toggleFavorite } = useStore();
  const food = foods[String(id)];
  const existing = entryId ? entries.find((e) => e.id === entryId) : undefined;

  const [grams, setGrams] = useState(String(existing?.grams ?? food?.servings[1]?.grams ?? 100));
  const [slot, setSlot] = useState<MealSlot>(existing?.slot ?? slotForHour(new Date().getHours()));

  if (!food) return <Screen><Body>That food is not saved on this device.</Body><Btn label="Back" onPress={() => router.back()} /></Screen>;

  const g = parseNumber(grams);
  const valid = g !== undefined && g > 0 && g <= 5000;
  const n = nutrientsForGrams(food, valid ? g : 0);
  const reported = MICRO_KEYS.filter((k) => n[k] !== undefined);

  const save = () => {
    if (!valid) return;
    if (existing) updateEntry(existing.id, { grams: g, slot });
    else logFood({ foodId: food.id, grams: g, slot });
    router.dismissTo('/');
  };

  return (
    <Screen>
      <Title>{food.name}</Title>
      {food.brand ? <Muted>{food.brand}</Muted> : null}

      <Card>
        <Heading>Amount</Heading>
        <ChipRow>
          {food.servings.map((s) => (
            <Chip key={s.label} label={s.label} selected={g === s.grams} onPress={() => setGrams(String(s.grams))} />
          ))}
        </ChipRow>
        <Field label="Grams" value={grams} onChangeText={setGrams} keyboardType="decimal-pad" />
        {!valid ? <Muted>Enter an amount from 1 to 5,000 grams.</Muted> : null}
        <Heading>Meal</Heading>
        <ChipRow>
          {MEAL_SLOTS.map((s) => <Chip key={s} label={SLOT_LABEL[s]} selected={slot === s} onPress={() => setSlot(s)} />)}
        </ChipRow>
      </Card>

      <Card>
        <Heading>Nutrition for this amount</Heading>
        {MACRO_KEYS.map((k) => (
          <Row key={k}>
            <Body>{NUTRIENT_BY_KEY[k].label}</Body>
            <Muted>{`${fmt(n[k])} ${NUTRIENT_BY_KEY[k].unit}`}</Muted>
          </Row>
        ))}
        {reported.map((k) => (
          <Row key={k}>
            <Body>{NUTRIENT_BY_KEY[k].label}</Body>
            <Muted>{`${fmt(n[k])} ${NUTRIENT_BY_KEY[k].unit}`}</Muted>
          </Row>
        ))}
        {reported.length === 0 ? <Muted>This food does not list vitamins or minerals.</Muted> : null}
      </Card>

      <Btn label={existing ? 'Save changes' : `Log to ${SLOT_LABEL[slot]}`} onPress={save} disabled={!valid} />
      <Btn label={favorites.includes(food.id) ? 'Remove from favorites' : 'Add to favorites'} variant="secondary" onPress={() => toggleFavorite(food.id)} />
      {existing ? <Btn label="Remove from log" variant="danger" onPress={() => { removeEntry(existing.id); router.dismissTo('/'); }} /> : null}
    </Screen>
  );
}
