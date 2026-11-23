import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { nutrientsForGrams, sumNutrients, dateKey } from '../core/calc';
import { MEAL_SLOTS, type Food, type MealSlot } from '../core/types';
import { fmt, prettyDate, slotForHour, SLOT_LABEL } from '../lib/format';
import { checkConnection, FoodApiError, lookupBarcode, serverHost } from '../lib/foodApi';
import { useStore } from '../store';
import { Body, Btn, Card, Chip, ChipRow, Field, Heading, Muted, Row, Screen } from '../ui/components';
import { useColors } from '../ui/theme';
import { Text, View } from 'react-native';

function FoodRow({ food, onPress }: { food: Food; onPress: () => void }) {
  return (
    <Row label={`Open ${food.name}`} onPress={onPress}>
      <Body>{food.brand ? `${food.name} · ${food.brand}` : food.name}</Body>
      <Muted>{`${fmt(food.per100g.calories)} kcal / 100 g`}</Muted>
    </Row>
  );
}

export default function AddFood() {
  const router = useRouter();
  const colors = useColors();
  const params = useLocalSearchParams<{ date?: string; slot?: string }>();
  const todayKey = dateKey(new Date());
  const date = params.date ?? todayKey;
  const [slot, setSlot] = useState<MealSlot>((MEAL_SLOTS as readonly string[]).includes(String(params.slot)) ? (params.slot as MealSlot) : slotForHour(new Date().getHours()));
  const { foods, favorites, entries, meals, upsertFood, logMeal, deleteMeal } = useStore();
  const [query, setQuery] = useState('');
  const [barcode, setBarcode] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const favoriteFoods = useMemo(() => favorites.map((id) => foods[id]).filter(Boolean), [favorites, foods]);
  const recentFoods = useMemo(() => {
    const seen = new Set<string>();
    const out: Food[] = [];
    for (const e of [...entries].sort((a, b) => b.loggedAt - a.loggedAt)) {
      if (seen.has(e.foodId) || favorites.includes(e.foodId) || !foods[e.foodId]) continue;
      seen.add(e.foodId);
      out.push(foods[e.foodId]);
      if (out.length >= 8) break;
    }
    return out;
  }, [entries, foods, favorites]);

  const open = (f: Food) => {
    upsertFood(f);
    router.push({ pathname: '/food/[id]', params: { id: f.id, slot, date } });
  };

  function runSearch() {
    const q = query.trim();
    if (q.length < 2) return setMessage('Type at least 2 characters.');
    setMessage(null);
    router.push({ pathname: '/search-results', params: { q, slot, date } });
  }

  async function runCheck() {
    setBusy(true);
    setMessage('Checking…');
    const r = await checkConnection();
    setMessage(r.ok ? `Connected to ${serverHost()}. Packaged products and barcodes work. ${r.usda ? 'Everyday-food search is on.' : 'Everyday-food search (USDA) is off until a USDA key is added to the server.'}` : r.message);
    setBusy(false);
  }

  async function runBarcode() {
    const code = barcode.replace(/\D/g, '');
    if (code.length < 8 || code.length > 14) return setMessage('Barcodes have 8 to 14 digits.');
    setBusy(true);
    setMessage(null);
    try {
      const f = await lookupBarcode(code);
      if (f) open(f);
      else setMessage('No product found for that barcode. You can create a custom food instead.');
    } catch (e) {
      setMessage(e instanceof FoodApiError ? e.message : 'Lookup failed.');
    } finally {
      setBusy(false);
    }
  }

  function addSavedMeal(mealId: string) {
    logMeal(mealId, slot, date);
    router.dismissTo('/');
  }

  return (
    <Screen>
      <Card>
        <Heading>{`Adding to ${SLOT_LABEL[slot]} · ${prettyDate(date, todayKey)}`}</Heading>
        <ChipRow>
          {MEAL_SLOTS.map((s) => <Chip key={s} label={SLOT_LABEL[s]} selected={slot === s} onPress={() => setSlot(s)} />)}
        </ChipRow>
      </Card>

      <Card>
        <Heading>Search foods</Heading>
        <Field label="Search foods" value={query} onChangeText={(t) => { setQuery(t); setMessage(null); }} onSubmitEditing={runSearch} placeholder="Banana, oats, greek yogurt" returnKeyType="search" />
        <Btn label="Search" onPress={runSearch} />
      </Card>

      <Card>
        <Heading>Barcode</Heading>
        <Field label="Barcode number" value={barcode} onChangeText={setBarcode} keyboardType="number-pad" placeholder="3017620422003" />
        <Btn label="Look up barcode" variant="secondary" onPress={runBarcode} disabled={busy} />
        <Btn label="Scan with camera" variant="secondary" onPress={() => router.push({ pathname: '/scan', params: { slot, date } })} />
      </Card>

      {message ? <Text style={{ color: colors.muted }} role="status">{message}</Text> : null}

      <>
          {meals.length > 0 ? (
            <Card>
              <Heading>Saved meals</Heading>
              {meals.map((m) => {
                const kcal = sumNutrients(m.items.map((i) => (foods[i.foodId] ? nutrientsForGrams(foods[i.foodId], i.grams) : {}))).calories;
                return (
                  <View key={m.id} style={{ gap: 8 }}>
                    <Row>
                      <Body>{m.name}</Body>
                      <Muted>{`${m.items.length} items · ${fmt(kcal)} kcal`}</Muted>
                    </Row>
                    <Btn label={`Log ${m.name} to ${SLOT_LABEL[slot]}`} onPress={() => addSavedMeal(m.id)} />
                    <Btn label={`Delete ${m.name}`} variant="danger" onPress={() => deleteMeal(m.id)} />
                  </View>
                );
              })}
            </Card>
          ) : null}
          {favoriteFoods.length > 0 ? (
            <Card>
              <Heading>Favorites</Heading>
              {favoriteFoods.map((f) => <FoodRow key={f.id} food={f} onPress={() => open(f)} />)}
            </Card>
          ) : null}
          {recentFoods.length > 0 ? (
            <Card>
              <Heading>Recent</Heading>
              {recentFoods.map((f) => <FoodRow key={f.id} food={f} onPress={() => open(f)} />)}
            </Card>
          ) : null}
      </>

      <Btn label="Create a custom food" variant="secondary" onPress={() => router.push({ pathname: '/food/new', params: { slot, date } })} />
      <Btn label="New saved meal" variant="secondary" onPress={() => router.push('/meal/new')} />
      <Btn label="Check food database connection" variant="secondary" onPress={runCheck} disabled={busy} />
    </Screen>
  );
}
