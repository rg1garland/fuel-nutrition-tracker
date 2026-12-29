// The weekly workout board on Train and Report: chart per day, workouts listed per day, move to another day.
import { start } from './lib.mjs';

const { page, check, finish } = await start();
const body = () => page.locator('body').innerText();
const key = (off) => { const d = new Date(); d.setDate(d.getDate() + off); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const idx = (new Date().getDay() + 6) % 7; // Monday = 0
const monday = key(-idx);
const wed = key(2 - idx);
const at = (date, h) => { const [y, m, d] = date.split('-').map(Number); return new Date(y, m - 1, d, h).getTime(); };
const state = { workouts: [
  { id: 'w1', date: monday, startedAt: at(monday, 7), sport: 'Running', durationSec: 45 * 60, distanceM: 8000, calories: 450 },
  { id: 'w2', date: wed, startedAt: at(wed, 18), sport: 'Cycling', durationSec: 60 * 60, calories: 500 },
] };
await page.addInitScript((s) => { try { if (!localStorage.getItem('fuel-data-v1')) localStorage.setItem('fuel-data-v1', JSON.stringify({ state: s, version: 1 })); } catch {} }, state);

await page.goto('http://localhost:5173/');
await page.getByRole('tab', { name: 'Train' }).click();
await page.getByRole('img', { name: /^Mon: / }).waitFor({ timeout: 20000 });

check('Chart has a column for each day', (await page.getByRole('img', { name: /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun): / }).count()) === 7);
check('Monday shows its 45 minute run', (await page.getByRole('img', { name: 'Mon: 45 min done' }).count()) === 1);
check('Wednesday shows its 60 minute ride', (await page.getByRole('img', { name: 'Wed: 60 min done' }).count()) === 1);
let t = await body();
check('Week total adds up', /Workouts this week: 105 min · 950 kcal/.test(t));
check('Each day lists its workouts', /Running · 45 min · 8\.0 km/.test(t) || /Running · 45 min · 5\.0 mi/.test(t) || /Running · 45 min/.test(t));

check('Legend names the sports done this week', (await page.getByText('Running', { exact: true }).count()) >= 1 && (await page.getByText('Cycling', { exact: true }).count()) >= 1);

// move Monday's run to Thursday
await page.getByRole('button', { name: 'Move Running on Mon to another day' }).click();
check('Move offers the other six days', (await page.getByRole('radio', { name: /^To (Tue|Wed|Thu|Fri|Sat|Sun) \d+$/ }).count()) === 6);
await page.getByRole('radio', { name: new RegExp(`^To Thu ${Number(key(3 - idx).slice(8))}$`) }).click();
await page.waitForTimeout(300);
check('Monday is now empty', (await page.getByRole('img', { name: 'Mon: 0 min done' }).count()) === 1);
check('Thursday now has the run', (await page.getByRole('img', { name: 'Thu: 45 min done' }).count()) === 1);
check('Week total is unchanged by a move', /Workouts this week: 105 min · 950 kcal/.test(await body()));

// the move is kept, and Report shows the same week
await page.reload();
await page.getByRole('tab', { name: 'Report' }).click();
await page.getByRole('img', { name: 'Thu: 45 min done' }).waitFor({ timeout: 20000 });
const dayLabels = () => page.getByRole('img').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')).filter((l) => /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun):/.test(l ?? '')));
let labels = [];
for (let i = 0; i < 20; i++) { labels = await dayLabels(); if (labels.length === 7) break; await page.waitForTimeout(250); }
check('Report shows the weekly chart with the moved workout', labels.includes('Thu: 45 min done') && labels.includes('Mon: 0 min done'), labels.join(' | '));

// week navigation
await page.getByRole('button', { name: 'Next week' }).click();
await page.waitForTimeout(200);
check('Next week is empty', (await page.getByRole('img', { name: 'Thu: 0 min done' }).count()) === 1 && /Workouts this week: 0 min/.test(await body()));
await page.getByRole('button', { name: 'Previous week' }).click();
check('Previous week brings it back', (await page.getByRole('img', { name: 'Thu: 45 min done' }).count()) === 1);

finish();
