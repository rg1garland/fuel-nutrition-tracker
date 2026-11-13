import { useRouter } from 'expo-router';
import { useState } from 'react';
import { nutrientsForGrams, sumNutrients } from '../../core/calc';
import { MEAL_SLOTS, type MealSlot } from '../../core/types';
import { fmt, slotForHour, SLOT_LABEL } from '../../lib/format';
import { useStore } from '../../store';
import { Body, Btn, Card, Chip, ChipRow, Heading, Muted, Row, Screen } from '../../ui/components';

export default function Meals() {
  const router = useRouter();
  const { meals, foods, logMeal, deleteMeal } = useStore();
  const [slot, setSlot] = useState<MealSlot>(slotForHour(new Date().getHours()));
  const [notice, setNotice] = useState<string | null>(null);

  return (
    <Screen>
      <Card>
        <Heading>Log to</Heading>
        <ChipRow>
          {MEAL_SLOTS.map((s) => <Chip key={s} label={SLOT_LABEL[s]} selected={slot === s} onPress={() => setSlot(s)} />)}
        </ChipRow>
      </Card>
      {notice ? <Muted>{notice}</Muted> : null}
      {meals.length === 0 ? (
        <Card><Body>Save foods you eat together as a meal, then log them with one tap.</Body></Card>
      ) : (
        meals.map((m) => {
          const kcal = sumNutrients(m.items.map((i) => (foods[i.foodId] ? nutrientsForGrams(foods[i.foodId], i.grams) : {}))).calories;
          return (
            <Card key={m.id}>
              <Row>
                <Heading>{m.name}</Heading>
                <Muted>{`${m.items.length} items · ${fmt(kcal)} kcal`}</Muted>
              </Row>
              <Btn label={`Log ${m.name} to ${SLOT_LABEL[slot]}`} onPress={() => setNotice(`Logged ${logMeal(m.id, slot)} items from ${m.name} to ${SLOT_LABEL[slot]}.`)} />
              <Btn label={`Delete ${m.name}`} variant="danger" onPress={() => deleteMeal(m.id)} />
            </Card>
          );
        })
      )}
      <Btn label="New meal" variant="secondary" onPress={() => router.push('/meal/new')} />
    </Screen>
  );
}
