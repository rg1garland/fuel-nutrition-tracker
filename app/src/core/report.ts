import { addDays, type Coverage } from './calc';
import { NUTRIENT_BY_KEY, type NutrientKey, type Nutrients } from './nutrients';
import type { Targets } from './types';
import type { Workout } from './workouts';

export type Tone = 'good' | 'note' | 'info';
export interface ReportLine {
  tone: Tone;
  text: string;
}
export interface DayReport {
  date: string;
  empty: boolean;
  headline: string;
  lines: ReportLine[];
}

export interface ReportInput {
  date: string;
  totals: Nutrients;
  targets: Targets;
  /** Daily values for the nutrients this person can see, already personalized. */
  dailyValues: Partial<Record<NutrientKey, number>>;
  /** Nutrients to comment on (their plan's visible set). */
  nutrients: NutrientKey[];
  /** How much of the day's food each nutrient's total is based on. Left out means all of it. */
  coverage?: Partial<Record<NutrientKey, Coverage>>;
  workouts: Workout[];
  /** Calories added to today's goal for training (Athlete). */
  extraKcal?: number;
  /** Number of items logged that day. */
  entryCount: number;
  /** Totals for the previous 7 days that had any food, to compare against. */
  weekCalories?: number[];
}

const r = (n: number) => Math.round(n);
/** Below this share of the day's calories, a low total may only mean missing data. */
const ENOUGH_DATA = 0.8;
const LIMIT_KEYS: NutrientKey[] = ['sodium', 'sugar', 'saturatedFat'];

/** Rules-based, wellness-only wording. No diagnosis, no medical advice, no treatment claims. */
export function buildReport(i: ReportInput): DayReport {
  if (i.entryCount === 0) {
    return { date: i.date, empty: true, headline: 'Nothing logged yet', lines: [{ tone: 'info', text: 'Log what you eat and your report will appear here.' }] };
  }
  const lines: ReportLine[] = [];
  const cal = i.totals.calories ?? 0;
  const goal = i.targets.calories;
  const calPct = goal > 0 ? cal / goal : 0;
  let headline: string;
  if (calPct < 0.6) headline = 'Light day so far';
  else if (calPct <= 1.1) headline = 'Right around your calorie goal';
  else headline = 'Above your calorie goal';
  lines.push({ tone: calPct >= 0.9 && calPct <= 1.1 ? 'good' : 'info', text: `${r(cal)} of ${r(goal)} kcal (${r(calPct * 100)}%).` });

  const protein = i.totals.protein ?? 0;
  if (i.targets.protein > 0) {
    const p = protein / i.targets.protein;
    lines.push(p >= 0.9 ? { tone: 'good', text: `Protein is on track: ${r(protein)} of ${r(i.targets.protein)} g.` } : { tone: 'note', text: `Protein is ${r(protein)} of ${r(i.targets.protein)} g. A protein-rich food in your next meal would close the gap.` });
  }

  const lows: string[] = [];
  const highs: string[] = [];
  const unsure: string[] = [];
  let judged = 0;
  for (const key of i.nutrients) {
    const dv = i.dailyValues[key];
    const info = NUTRIENT_BY_KEY[key];
    const amount = i.totals[key];
    if (!dv || !info || amount === undefined) continue;
    const pct = amount / dv;
    const cover = i.coverage?.[key];
    const enough = !cover || cover.share >= ENOUGH_DATA;
    if (enough) judged++;
    if (LIMIT_KEYS.includes(key)) {
      if (pct > 1) highs.push(`${info.label} (${r(pct * 100)}% of the limit)`);
      else if (!enough) unsure.push(`${info.label} (${cover.listed} of ${cover.total} foods)`);
    } else if (!enough) {
      if (pct < 1) unsure.push(`${info.label} (${cover.listed} of ${cover.total} foods)`);
    } else if (pct < 0.5) lows.push(`${info.label} (${r(pct * 100)}%)`);
  }
  if (highs.length) lines.push({ tone: 'note', text: `Over the daily limit: ${highs.join(', ')}.` });
  if (lows.length) lines.push({ tone: 'note', text: `Below half of the daily value so far: ${lows.join(', ')}.` });
  if (unsure.length) lines.push({ tone: 'info', text: `Too few foods list these to say whether they are low or high: ${unsure.join(', ')}.` });
  if (judged > 0 && !highs.length && !lows.length && !unsure.length) lines.push({ tone: 'good', text: 'The nutrients you are watching look balanced for today.' });
  const missing = i.nutrients.filter((k) => i.dailyValues[k] && i.totals[k] === undefined).map((k) => NUTRIENT_BY_KEY[k]?.label).filter(Boolean);
  if (missing.length) lines.push({ tone: 'info', text: `Not counted yet because the foods logged have no data for: ${missing.join(', ')}.` });

  if (i.workouts.length) {
    const mins = r(i.workouts.reduce((a, w) => a + w.durationSec, 0) / 60);
    const burned = i.workouts.reduce((a, w) => a + (w.calories ?? 0), 0);
    lines.push({ tone: 'info', text: `Training: ${i.workouts.length} workout${i.workouts.length > 1 ? 's' : ''}, ${mins} min${burned ? `, about ${burned} kcal burned` : ''}. ${i.extraKcal ? `Your goal today includes +${i.extraKcal} kcal for it.` : 'Your calorie goal does not change automatically.'}` });
  }

  const week = (i.weekCalories ?? []).filter((c) => c > 0);
  if (week.length >= 3) {
    const avg = week.reduce((a, b) => a + b, 0) / week.length;
    lines.push({ tone: 'info', text: `Your average on logged days this past week is ${r(avg)} kcal.` });
  }
  lines.push({ tone: 'info', text: 'General wellness information, not medical advice.' });
  return { date: i.date, empty: false, headline, lines };
}

/** The seven calendar days before `date`. */
export const previousDays = (date: string) => Array.from({ length: 7 }, (_, n) => addDays(date, -(n + 1)));
