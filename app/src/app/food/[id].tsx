import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { loggedFood, nutrientsForGrams } from '../../core/calc';
import { defaultServing, filledText, lastAmounts, originText, TRUST_HELP, trustOf, usualAmount } from '../../core/foodList';
import { MACRO_KEYS, NUTRIENT_BY_KEY, MICRO_KEYS } from '../../core/nutrients';
import { isWeight, servingAmount, servingGrams, stepCount } from '../../core/servings';
import { deepEqual } from '../../core/sync';
import { MEAL_SLOTS, type LoggedServing, type MealSlot, type Serving } from '../../core/types';
import { amountName, amountShown, amountStored, amountUnit } from '../../core/units';
import { fmt, parseNumber, slotForHour, SLOT_LABEL } from '../../lib/format';
import { removeWithUndo } from '../../lib/quickLog';
import { fetchPortions } from '../../lib/foodApi';
import { useUnits } from '../../lib/units';
import { keepFood, saveFood, useFood } from '../../lib/viewedFoods';
import { useStore } from '../../store';
import { View } from 'react-native';
import { ReportProblem } from '../../ui/ReportProblem';
import { Body, Btn, Card, Chip, ChipRow, Field, Heading, Muted, Row, Screen, Title } from '../../ui/components';
import { useColors } from '../../ui/theme';

export default function FoodDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const food = useFood(String(id));
  // A custom food whose serving size was edited starts over, so an old size cannot stay picked.
  return <FoodForm key={food?.source === 'custom' ? JSON.stringify(food.servings) : 'food'} />;
}

function FoodForm() {
  const { id, entry: entryId, slot: slotParam, date } = useLocalSearchParams<{ id: string; entry?: string; slot?: string; date?: string }>();
  const router = useRouter();
  const colors = useColors();
  const { foods, foodSnapshots, entries, favorites, logFood, updateEntry, refreshEntry, toggleFavorite, setArchived } = useStore();
  const live = useFood(String(id));
  const existing = entryId ? entries.find((e) => e.id === entryId) : undefined;
  // A logged entry shows the numbers it was logged with, not the food's current ones.
  const food = existing ? loggedFood(existing, foods, foodSnapshots) : live;
  const outdated = Boolean(existing && live && food && !(deepEqual(live.per100g, food.per100g) && live.basis === food.basis));

  const system = useUnits((s) => s.system);
  // The exact grams are kept beside the text: ounces are shown rounded, and reading them back would turn 50 g into 49.9 g.
  // A new entry starts at the amount logged last time, or else the usual serving.
  const [last] = useState(() => (existing ? undefined : lastAmounts(entries, foods, foodSnapshots).get(String(id))));
  const [first] = useState(() => (food ? usualAmount(food, last) : { grams: 100 }));
  const basis = food?.basis;
  const [grams, setGrams] = useState<number | undefined>(existing?.grams ?? first.grams);
  // The size being counted, such as "1 large (50 g)". Undefined when the amount is a weight.
  const [size, setSize] = useState<Serving | undefined>(() => { const s = existing ? existing.serving : first.serving; return s && { label: s.label, grams: s.grams }; });
  const [count, setCount] = useState(String((existing ? existing.serving : first.serving)?.count ?? 1));
  const [amount, setAmount] = useState(String(amountShown(grams ?? 100, system, basis)));
  const touched = useRef(false);
  const weigh = (g: number | undefined) => { setGrams(g); setAmount(g === undefined ? '' : String(amountShown(g, system, basis))); };
  const pick = (s: Serving) => { setSize(isWeight(s) ? undefined : s); setCount('1'); weigh(s.grams); };
  const typeCount = (text: string) => {
    touched.current = true;
    setCount(text);
    const n = parseNumber(text);
    weigh(size && n !== undefined ? servingGrams(size, n) : undefined);
  };
  const type = (text: string) => {
    touched.current = true;
    setSize(undefined);
    setAmount(text);
    const n = parseNumber(text);
    setGrams(n === undefined ? undefined : Math.round(amountStored(n, system, basis) * 100) / 100);
  };
  const [slot, setSlot] = useState<MealSlot>(existing?.slot ?? ((MEAL_SLOTS as readonly string[]).includes(String(slotParam)) ? (slotParam as MealSlot) : slotForHour(new Date().getHours())));

  // Everyday USDA foods list only "100 g" at first; fetch their household portions once ("1 medium", "1 cup").
  const needsPortions = Boolean(live && live.source === 'usda' && !live.portionsChecked && trustOf(live) === 'verified');
  useEffect(() => {
    if (!live || !needsPortions) return;
    let open = true;
    fetchPortions(live.id)
      .then((found) => {
        if (!open || found.length === 0) return;
        const have = new Set(live.servings.map((s) => s.label));
        const next = { ...live, servings: [...live.servings, ...found.filter((s) => !have.has(s.label))], portionsChecked: true };
        keepFood(next);
        if (!existing && !last && !touched.current) pick(defaultServing(next));
      })
      .catch(() => {});
    return () => { open = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live?.id, needsPortions]);

  if (!food) return <Screen><Body>That food is not saved on this device.</Body><Btn label="Back" onPress={() => router.back()} /></Screen>;

  const g = grams;
  const valid = g !== undefined && g > 0 && g <= 5000;
  const n = nutrientsForGrams(food, valid ? g : 0);
  const reported = MICRO_KEYS.filter((k) => n[k] !== undefined);

  const times = parseNumber(count);
  const serving: LoggedServing | undefined = size && times ? { ...size, count: times } : undefined;

  const save = () => {
    if (!valid) return;
    if (existing) updateEntry(existing.id, { grams: g, slot, serving });
    else {
      saveFood(food);
      logFood({ foodId: food.id, grams: g, slot, serving, ...(date ? { date: String(date) } : {}) });
    }
    router.dismissTo('/');
  };

  return (
    <View style={{ flex: 1 }}>
    <Screen>
      <Title>{food.name}</Title>
      {food.brand ? <Muted>{food.brand}</Muted> : null}
      <Muted>{TRUST_HELP[trustOf(food)]}</Muted>
      {food.origin ? <Muted>{originText(food.origin)}</Muted> : null}
      {filledText(food) ? <Muted>{filledText(food)}</Muted> : null}
      {food.archived ? <Muted>You removed this food from your lists.</Muted> : null}
      {outdated && existing ? (
        <Card>
          <Muted>This food&apos;s numbers have changed since you logged it. This entry keeps the old ones.</Muted>
          <Btn label="Use the new numbers" variant="secondary" onPress={() => refreshEntry(existing.id)} />
        </Card>
      ) : null}

      <Card>
        <Heading>Amount</Heading>
        <ChipRow>
          {food.servings.map((s) => (
            <Chip key={s.label} label={s.label} selected={size ? size.label === s.label : isWeight(s) && g !== undefined && Math.abs(g - s.grams) < 0.05} onPress={() => { touched.current = true; pick(s); }} />
          ))}
        </ChipRow>
        {size ? (
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
            <Btn label="−" name="One less" onPress={() => typeCount(String(stepCount(times ?? 1, -1)))} variant="secondary" />
            <View style={{ flex: 1 }}><Field label="How many" value={count} onChangeText={typeCount} keyboardType="decimal-pad" /></View>
            <Btn label="+" name="One more" onPress={() => typeCount(String(stepCount(times ?? 0, 1)))} variant="secondary" />
          </View>
        ) : null}
        <Field label={amountName(system, basis)} value={amount} onChangeText={type} keyboardType="decimal-pad" />
        {valid && system === 'us' ? <Muted>{`About ${g < 10 ? Math.round(g * 10) / 10 : Math.round(g)} ${basis ?? 'g'}`}</Muted> : null}
        {!valid ? <Muted>{system === 'us' ? 'Enter an amount up to 176 ounces.' : `Enter an amount from 1 to 5,000 ${basis === 'ml' ? 'milliliters' : 'grams'}.`}</Muted> : null}
        <Heading>Meal</Heading>
        <ChipRow>
          {MEAL_SLOTS.map((s) => <Chip key={s} label={SLOT_LABEL[s]} selected={slot === s} onPress={() => setSlot(s)} />)}
        </ChipRow>
      </Card>

      <Card>
        <Heading>Nutrition facts</Heading>
        <Muted>{valid ? `For ${serving ? `${servingAmount(serving)} · ` : ''}${fmt(amountShown(g, system, basis))} ${amountUnit(system, basis)}` : 'Enter an amount to see the facts.'}</Muted>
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

      <Btn label={favorites.includes(food.id) ? 'Remove from favorites' : 'Add to favorites'} variant="secondary" onPress={() => { saveFood(live ?? food); toggleFavorite(food.id); }} />
      {live?.source === 'custom' ? (
        <>
          <Btn label="Edit this food" variant="secondary" onPress={() => router.push({ pathname: '/food/new', params: { edit: live.id } })} />
          <Btn label={live.archived ? 'Put back in my lists' : 'Remove from my lists'} variant="secondary" onPress={() => setArchived(live.id, !live.archived)} />
        </>
      ) : null}
      {food.source !== 'custom' ? <ReportProblem foodId={food.id} /> : null}
      {existing ? <Btn label="Remove from log" variant="danger" onPress={() => { removeWithUndo(existing.id, food.name); router.dismissTo('/'); }} /> : null}
    </Screen>
    {/* Pinned to the bottom so Add is always in reach, however long the nutrition facts are. */}
    <View style={{ padding: 16, paddingBottom: 20, backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.border }}>
      <Btn label={existing ? 'Save changes' : `Add to ${SLOT_LABEL[slot]}`} onPress={save} disabled={!valid} />
    </View>
    </View>
  );
}
