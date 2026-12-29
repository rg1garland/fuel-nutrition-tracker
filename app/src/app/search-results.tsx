import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { dateKey } from '../core/calc';
import { lastAmounts, mergeFresh, rankFoods } from '../core/foodList';
import { MEAL_SLOTS, type Food, type MealSlot } from '../core/types';
import { FoodApiError, searchFoods } from '../lib/foodApi';
import { SLOT_LABEL, slotForHour } from '../lib/format';
import { quickLog } from '../lib/quickLog';
import { keepFood } from '../lib/viewedFoods';
import { useStore } from '../store';
import { Btn, Card, Heading, Muted, Screen } from '../ui/components';
import { useColors } from '../ui/theme';
import { FoodRow } from '../ui/FoodRow';

/** The list of foods found for a search. It opens as its own screen so it is obvious that the search ran. */
export default function SearchResults() {
  const router = useRouter();
  const colors = useColors();
  const params = useLocalSearchParams<{ q?: string; date?: string; slot?: string }>();
  const q = (params.q ?? '').trim();
  const date = params.date ?? dateKey(new Date());
  const slot: MealSlot = (MEAL_SLOTS as readonly string[]).includes(String(params.slot)) ? (params.slot as MealSlot) : slotForHour(new Date().getHours());
  const { foods, foodSnapshots, favorites, entries } = useStore();
  const [results, setResults] = useState<Food[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setResults(null);
    setMessage(null);
    searchFoods(q)
      .then((r) => {
        if (cancelled) return;
        const ranked = rankFoods(q, useStore.getState().foods, useStore.getState().favorites, useStore.getState().entries, r.foods);
        setResults([...ranked.mine, ...ranked.other]);
        if (ranked.mine.length + ranked.other.length === 0) setMessage('No matches. Try a simpler word, or create a custom food.');
        else if (r.partial) setMessage('One food database did not answer, so some results may be missing.');
      })
      .catch((e) => {
        if (cancelled) return;
        const ranked = rankFoods(q, useStore.getState().foods, useStore.getState().favorites, useStore.getState().entries, []);
        setResults(ranked.mine);
        setMessage(e instanceof FoodApiError ? e.message : 'Search failed.');
      });
    return () => { cancelled = true; };
  }, [q]);

  const open = (f: Food) => {
    keepFood(f);
    router.push({ pathname: '/food/[id]', params: { id: f.id, slot, date } });
  };
  const last = lastAmounts(entries, foods, foodSnapshots);
  const ranked = results ? rankFoods(q, foods, favorites, entries, results.map((f) => (foods[f.id] ? mergeFresh(foods[f.id], f) : f))) : null;

  return (
    <Screen>
      <Card>
        <Heading>{`Results for "${q}"`}</Heading>
        {results === null ? <Muted>Searching…</Muted> : <Muted>{`${results.length} ${results.length === 1 ? 'food' : 'foods'} found`}</Muted>}
      </Card>
      {message ? <Text style={{ color: colors.muted }} role="status">{message}</Text> : null}
      {ranked && results && results.length > 0 ? (
        <>
          {ranked.mine.length > 0 ? <Card><Heading>Your foods</Heading>{ranked.mine.map((f) => <FoodRow key={f.id} food={f} last={last.get(f.id)} onPress={() => open(f)} onAdd={(a) => quickLog(f, a, slot, date)} addTo={SLOT_LABEL[slot]} />)}</Card> : null}
          {ranked.other.length > 0 ? <Card><Heading>From the food database</Heading>{ranked.other.map((f) => <FoodRow key={f.id} food={f} onPress={() => open(f)} />)}</Card> : null}
        </>
      ) : null}
      {results ? <Btn label="Create a custom food" variant="secondary" onPress={() => router.push({ pathname: '/food/new', params: { slot, date } })} /> : null}
    </Screen>
  );
}
