import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { nutrientsForGrams, sumNutrients, dateKey } from '../core/calc';
import { findByBarcode, lastAmounts, rankFoods } from '../core/foodList';
import { MEAL_SLOTS, type Food, type MealSlot } from '../core/types';
import { fmt, prettyDate, slotForHour, SLOT_LABEL } from '../lib/format';
import { checkConnection, FoodApiError, lookupBarcode, serverHost } from '../lib/foodApi';
import { quickLog } from '../lib/quickLog';
import { offerUndo } from '../lib/undo';
import { useSuggestions } from '../lib/useSuggestions';
import { keepFood } from '../lib/viewedFoods';
import { useStore } from '../store';
import { Body, Btn, Card, Chip, ChipRow, Field, Heading, Muted, Row, Screen } from '../ui/components';
import { useColors } from '../ui/theme';
import { Text, View } from 'react-native';
import { BarcodeIcon } from '../ui/BarcodeIcon';
import { FoodRow } from '../ui/FoodRow';

/** Custom foods listed before "Show all". */
const CUSTOM_SHOWN = 5;

export default function AddFood() {
  const router = useRouter();
  const colors = useColors();
  const params = useLocalSearchParams<{ date?: string; slot?: string; typeBarcode?: string }>();
  const todayKey = dateKey(new Date());
  const date = params.date ?? todayKey;
  const [slot, setSlot] = useState<MealSlot>((MEAL_SLOTS as readonly string[]).includes(String(params.slot)) ? (params.slot as MealSlot) : slotForHour(new Date().getHours()));
  const { foods, foodSnapshots, favorites, entries, meals, logMeal, removeEntries } = useStore();
  const [query, setQuery] = useState('');
  const [showAll, setShowAll] = useState(false);
  const [showRemoved, setShowRemoved] = useState(false);
  const [barcode, setBarcode] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const favoriteFoods = useMemo(() => favorites.map((id) => foods[id]).filter(Boolean), [favorites, foods]);
  const recentFoods = useMemo(() => {
    const seen = new Set<string>();
    const out: Food[] = [];
    for (const e of [...entries].sort((a, b) => b.loggedAt - a.loggedAt)) {
      if (seen.has(e.foodId) || favorites.includes(e.foodId) || !foods[e.foodId] || foods[e.foodId].archived) continue;
      seen.add(e.foodId);
      out.push(foods[e.foodId]);
      if (out.length >= 8) break;
    }
    return out;
  }, [entries, foods, favorites]);

  const open = (f: Food) => {
    keepFood(f);
    router.push({ pathname: '/food/[id]', params: { id: f.id, slot, date } });
  };

  const typing = query.trim().length >= 2;
  const suggested = useSuggestions(query);
  // The person's own foods show at once; everyday foods follow after a short pause.
  const { mine: found, other } = useMemo(() => (typing ? rankFoods(query, foods, favorites, entries, suggested) : { mine: [], other: [] }), [typing, query, foods, favorites, entries, suggested]);
  const local = found.slice(0, 5);
  const others = other.slice(0, 8);
  const last = useMemo(() => lastAmounts(entries, foods, foodSnapshots), [entries, foods, foodSnapshots]);
  const custom = useMemo(() => Object.values(foods).filter((f) => f.source === 'custom').sort((a, b) => a.name.localeCompare(b.name)), [foods]);
  const customFoods = custom.filter((f) => !f.archived);
  const removedFoods = custom.filter((f) => f.archived);
  const mine = (f: Food) => <FoodRow key={f.id} food={f} last={last.get(f.id)} onPress={() => open(f)} onAdd={(a) => quickLog(f, a, slot, date)} addTo={SLOT_LABEL[slot]} />;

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
    if (!r.ok) {
      setMessage(r.message);
    } else {
      const usda = r.usda === 'available'
        ? 'USDA: connected; everyday-food search is on.'
        : r.usda === 'missing_key'
          ? 'USDA key missing; everyday-food search is off.'
          : 'USDA failing; everyday-food search may be unavailable.';
      const off = r.openFoodFacts === 'available'
        ? 'Open Food Facts: connected; packaged products and barcodes are on.'
        : 'Open Food Facts failing; packaged products and barcodes may be unavailable.';
      setMessage(`Fuel server connected at ${serverHost()}. ${usda} ${off}`);
    }
    setBusy(false);
  }

  async function runBarcode() {
    const code = barcode.replace(/\D/g, '');
    if (code.length < 8 || code.length > 14) return setMessage('Barcodes have 8 to 14 digits.');
    setBusy(true);
    setMessage(null);
    try {
      const f = findByBarcode(foods, code) ?? (await lookupBarcode(code));
      if (f) open(f);
      else setMessage('No product found for that barcode. You can create a custom food instead.');
    } catch (e) {
      setMessage(e instanceof FoodApiError ? e.message : 'Lookup failed.');
    } finally {
      setBusy(false);
    }
  }

  function addSavedMeal(mealId: string, name: string) {
    const had = new Set(entries.map((e) => e.id));
    logMeal(mealId, slot, date);
    const added = useStore.getState().entries.filter((e) => !had.has(e.id)).map((e) => e.id);
    if (added.length) offerUndo(`Added ${name} to ${SLOT_LABEL[slot]}.`, () => removeEntries(added));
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
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Field label="Search foods" value={query} onChangeText={(t) => { setQuery(t); setMessage(null); }} onSubmitEditing={runSearch} placeholder="Banana, oats, greek yogurt" returnKeyType="search" autoFocus={params.typeBarcode !== 'true'} autoCorrect={false} />
          </View>
          <BarcodeIcon onPress={() => router.push({ pathname: '/scan', params: { slot, date } })} />
        </View>
        <Btn label="Search" onPress={runSearch} />
      </Card>

      {params.typeBarcode === 'true' ? (
        <Card>
          <Heading>Barcode</Heading>
          <Field label="Barcode number" value={barcode} onChangeText={setBarcode} keyboardType="number-pad" placeholder="3017620422003" autoFocus />
          <Btn label="Look up barcode" variant="secondary" onPress={runBarcode} disabled={busy} />
        </Card>
      ) : null}

      {message ? <Text style={{ color: colors.muted }} role="status">{message}</Text> : null}

      {typing ? (
        <>
          {local.length > 0 ? <Card><Heading>Your foods</Heading>{local.map(mine)}</Card> : null}
          {others.length > 0 ? <Card><Heading>Everyday foods</Heading>{others.map((f) => <FoodRow key={f.id} food={f} onPress={() => open(f)} />)}</Card> : null}
          <Muted>Press Search for packaged foods and brands too.</Muted>
        </>
      ) : (
        <>
          {favoriteFoods.length > 0 ? <Card><Heading>Favorites</Heading>{favoriteFoods.map(mine)}</Card> : null}
          {recentFoods.length > 0 ? <Card><Heading>Recent</Heading>{recentFoods.map(mine)}</Card> : null}
          {customFoods.length > 0 ? (
            <Card>
              <Heading>Custom foods</Heading>
              {(showAll ? customFoods : customFoods.slice(0, CUSTOM_SHOWN)).map(mine)}
              {customFoods.length > CUSTOM_SHOWN && !showAll ? <Btn label={`Show all ${customFoods.length} custom foods`} variant="secondary" onPress={() => setShowAll(true)} /> : null}
            </Card>
          ) : null}
          {meals.length > 0 ? (
            <Card>
              <Heading>Saved meals</Heading>
              {meals.map((m) => {
                const kcal = sumNutrients(m.items.map((i) => (foods[i.foodId] ? nutrientsForGrams(foods[i.foodId], i.grams) : {}))).calories;
                return (
                  <View key={m.id} style={{ gap: 8 }}>
                    <Row label={`Edit meal ${m.name}, ${m.items.length} items, ${fmt(kcal)} kcal`} hint="Change its name or foods, or delete it" onPress={() => router.push({ pathname: '/meal/new', params: { edit: m.id } })}>
                      <View style={{ flex: 1 }}>
                        <Body>{m.name}</Body>
                        <Muted>{`${m.items.length} items · ${fmt(kcal)} kcal`}</Muted>
                      </View>
                      <Muted>Edit</Muted>
                    </Row>
                    <Btn label={`Log ${m.name} to ${SLOT_LABEL[slot]}`} onPress={() => addSavedMeal(m.id, m.name)} />
                  </View>
                );
              })}
            </Card>
          ) : null}
          {removedFoods.length > 0 ? (
            showRemoved
              ? <Card><Heading>Removed foods</Heading><Muted>Open one to put it back.</Muted>{removedFoods.map((f) => <FoodRow key={f.id} food={f} onPress={() => open(f)} />)}</Card>
              : <Btn label={`Show removed foods (${removedFoods.length})`} variant="secondary" onPress={() => setShowRemoved(true)} />
          ) : null}
        </>
      )}

      <Btn label="Create a custom food" variant="secondary" onPress={() => router.push({ pathname: '/food/new', params: { slot, date } })} />
      <Btn label="New saved meal" variant="secondary" onPress={() => router.push('/meal/new')} />
      <Btn label="Check food database connection" variant="secondary" onPress={runCheck} disabled={busy} />
    </Screen>
  );
}
