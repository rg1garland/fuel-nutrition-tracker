import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { dateKey } from '../core/calc';
import type { Food } from '../core/types';
import { fmt } from '../lib/format';
import { FoodApiError, searchFoods } from '../lib/foodApi';
import { useStore } from '../store';
import { Body, Btn, Card, Heading, Muted, Row, Screen } from '../ui/components';
import { useColors } from '../ui/theme';

/** The list of foods found for a search. It opens as its own screen so it is obvious that the search ran. */
export default function SearchResults() {
  const router = useRouter();
  const colors = useColors();
  const params = useLocalSearchParams<{ q?: string; date?: string; slot?: string }>();
  const q = (params.q ?? '').trim();
  const date = params.date ?? dateKey(new Date());
  const slot = params.slot;
  const upsertFood = useStore((s) => s.upsertFood);
  const [results, setResults] = useState<Food[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setResults(null);
    setMessage(null);
    const mine = Object.values(useStore.getState().foods).filter((f) => f.source === 'custom' && f.name.toLowerCase().includes(q.toLowerCase()));
    searchFoods(q)
      .then((r) => {
        if (cancelled) return;
        setResults([...mine, ...r.foods]);
        if (r.foods.length === 0 && mine.length === 0) setMessage('No matches. Try a simpler word, or create a custom food.');
        else if (r.partial) setMessage('One food database did not answer, so some results may be missing.');
      })
      .catch((e) => {
        if (cancelled) return;
        setResults(mine);
        setMessage(e instanceof FoodApiError ? e.message : 'Search failed.');
      });
    return () => { cancelled = true; };
  }, [q]);

  const open = (f: Food) => {
    upsertFood(f);
    router.push({ pathname: '/food/[id]', params: { id: f.id, slot, date } });
  };

  return (
    <Screen>
      <Card>
        <Heading>{`Results for "${q}"`}</Heading>
        {results === null ? <Muted>Searching…</Muted> : <Muted>{`${results.length} ${results.length === 1 ? 'food' : 'foods'} found`}</Muted>}
      </Card>
      {message ? <Text style={{ color: colors.muted }} role="status">{message}</Text> : null}
      {results && results.length > 0 ? (
        <Card>
          {results.map((f) => (
            <Row key={f.id} label={`Open ${f.name}`} onPress={() => open(f)}>
              <Body>{f.brand ? `${f.name} · ${f.brand}` : f.name}</Body>
              <Muted>{`${fmt(f.per100g.calories)} kcal / 100 g`}</Muted>
            </Row>
          ))}
        </Card>
      ) : null}
      {results ? <Btn label="Create a custom food" variant="secondary" onPress={() => router.push({ pathname: '/food/new', params: { slot, date } })} /> : null}
    </Screen>
  );
}
