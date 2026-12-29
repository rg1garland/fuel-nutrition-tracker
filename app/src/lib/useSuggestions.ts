import { useEffect, useState } from 'react';
import type { Food } from '../core/types';
import { suggestFoods } from './foodApi';

const PAUSE_MS = 250;

/** Everyday foods for what has been typed so far. Quietly empty when the server cannot be reached; the Search button reports that. */
export function useSuggestions(query: string): Food[] {
  const q = query.trim();
  const [found, setFound] = useState<{ q: string; foods: Food[] }>({ q: '', foods: [] });
  useEffect(() => {
    if (q.length < 2) return;
    let open = true;
    const timer = setTimeout(() => {
      suggestFoods(q).then((foods) => { if (open) setFound({ q, foods }); }).catch(() => {});
    }, PAUSE_MS);
    return () => { open = false; clearTimeout(timer); };
  }, [q]);
  // While the next answer is on its way, the last one is kept if it still fits, so the list does not blink.
  return q.length >= 2 && found.q && q.startsWith(found.q) ? found.foods.filter((f) => found.q === q || f.name.toLowerCase().includes(q.toLowerCase())) : [];
}
