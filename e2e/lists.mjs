// Race reminder on Today, food lists (your foods first, sizes, nutrition facts, Add), drag between meals.
import { start } from './lib.mjs';

const { page, check, finish } = await start({ width: 390, height: 844 });
const body = () => page.locator('body').innerText();
const key = (off) => { const d = new Date(); d.setDate(d.getDate() + off); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const food = (id, name, source, extra = {}) => ({ id, source, name, servings: [{ label: '100 g', grams: 100 }, { label: '1 cup (80 g)', grams: 80 }], per100g: { calories: 380, protein: 13, carbs: 67, fat: 7 }, ...extra });
const state = {
  foods: {
    'usda:1': food('usda:1', 'Oat bran', 'usda'),
    'usda:2': food('usda:2', 'Oatmeal raisin', 'usda'),
    'custom:1': food('custom:1', 'My oat cookies', 'custom'),
  },
  favorites: ['usda:1'],
  entries: [{ id: 'e1', date: key(0), slot: 'breakfast', foodId: 'usda:2', grams: 80, loggedAt: Date.now() }],
  races: [{ id: 'r1', name: 'Harbor 10K', sport: 'Running', date: key(30) }],
};
await page.addInitScript((s) => { try { if (!localStorage.getItem('fuel-data-v1')) localStorage.setItem('fuel-data-v1', JSON.stringify({ state: s, version: 1 })); } catch {} }, state);

await page.goto('http://localhost:5173/');
const race = page.getByRole('button', { name: /^Next race: Harbor 10K/ });
await race.waitFor({ timeout: 20000 });
check('Race reminder is on top of Today', /NEXT RACE/.test(await body()) && /30 days to go/.test(await body()));
const rb = await race.boundingBox();
const first = await page.getByRole('button', { name: /^Previous day/ }).boundingBox();
check('Race reminder sits above the day switcher', rb.y < first.y);
await race.click();
await page.getByRole('heading', { name: 'Races' }).waitFor();
check('Tapping it opens the Train tab with the races', /\/train/.test(page.url()) && /Harbor 10K/.test(await body()));
await page.getByRole('tab', { name: 'Today' }).click();

// search results: your foods first, with sizes
await page.getByRole('button', { name: /^Add food to / }).click();
await page.getByLabel('Search foods').fill('oat');
await page.getByRole('button', { name: 'Search', exact: true }).click();
await page.getByRole('button', { name: /Open Oats, Rolled/ }).waitFor();
const names = await page.getByRole('button', { name: /^Open / }).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
check('Favorites, recent and custom foods come before database results', ['Open Oat bran', 'Open Oatmeal raisin', 'Open My oat cookies', 'Open Oats, Rolled'].every((n, i) => names[i]?.startsWith(n)), names.join(' | '));
check('Screen readers hear the serving, source and calories too', names[0] === 'Open Oat bran, 1 cup (80 g), USDA reference, 304 kcal', names[0]);
const t = await body();
check('Rows show the serving size and calories', /1 cup \(80 g\)/.test(t) && /304 kcal/.test(t) && /Your foods/.test(t) && /From the food database/.test(t));
check('Rows say where the data comes from', /Oats, Rolled\s+100 g · USDA reference/.test(t) && /My oat cookies[\s\S]*· Yours/.test(t) && /Oat bran[\s\S]*· USDA reference/.test(t), t.slice(0, 400));

// tap a food: facts then an Add button
await page.getByRole('button', { name: 'Open Oats, Rolled' }).click();
await page.getByRole('heading', { name: 'Nutrition facts' }).waitFor();
await page.getByRole('radio', { name: '1 cup (81 g)' }).waitFor({ timeout: 8000 });
check('Everyday USDA foods get household portions from the server', /1 cup \(81 g\)/.test(await body()));
// open it, go back without logging: it must still be in the results
await page.goBack();
await page.getByRole('heading', { name: 'Results for "oat"' }).waitFor();
await page.waitForTimeout(300);
check('A food that was only looked at stays in the results', await page.getByRole('button', { name: 'Open Oats, Rolled' }).isVisible());
await page.getByRole('button', { name: 'Open Oats, Rolled' }).click();
await page.getByRole('radio', { name: '1 cup (81 g)' }).waitFor({ timeout: 8000 });
// report a problem: only the food, a reason and a note are sent
await page.getByRole('button', { name: 'Report a problem' }).click();
const send = page.getByRole('button', { name: 'Send report' });
check('Send report waits for a reason', await send.getAttribute('aria-disabled') === 'true');
await page.getByRole('radio', { name: 'Calories look wrong' }).click();
await page.getByLabel('Details (optional)').fill('Package says 150 kcal');
await send.click();
await page.getByText('Thanks. We will look at this food.').waitFor();
const sent = await (await fetch('http://localhost:8790/__test/reports')).json();
check('The server received the report with the food id and reason', sent.length === 1 && sent[0].foodId === 'usda:169705' && sent[0].reasons.calories === 1, JSON.stringify(sent));
const addBtn = page.getByRole('button', { name: /^Add to (Breakfast|Lunch|Dinner|Snacks)$/ });
const facts = await page.getByRole('heading', { name: 'Nutrition facts' }).boundingBox();
const add = await addBtn.boundingBox();
check('The food page explains the label', /USDA reference: measured, calculated or averaged by the USDA/.test(await body()));
check('Nutrition facts are listed above the Add button', facts.y < add.y && /Protein/.test(await body()));
await page.getByRole('radio', { name: 'Dinner' }).click();
await addBtn.click();
await page.getByText('Vitamins and minerals').waitFor();

// drag a food from Breakfast to Dinner
const handle = page.getByRole('button', { name: 'Drag Oatmeal raisin to another meal' });
await handle.waitFor();
await handle.dragTo(page.getByRole('button', { name: 'Select Dinner' }));
await page.waitForTimeout(400);
const tt = await body();
check('Dragging a food onto Dinner moves it there', tt.indexOf('Oatmeal raisin') > tt.indexOf('Dinner') && /Breakfast\s*\n(Adding here\s*\n)?\s*0 kcal/.test(tt), tt.slice(tt.indexOf('Breakfast'), tt.indexOf('Breakfast') + 200));

// without dragging, the meal is changed on the entry's own screen
await page.getByRole('button', { name: /^Edit Oatmeal raisin/ }).click();
await page.getByRole('radio', { name: 'Lunch' }).click();
await page.getByRole('button', { name: 'Save changes' }).click();
await page.getByText('Vitamins and minerals').waitFor();
const t3 = await body();
check('The meal can be changed without dragging', t3.indexOf('Oatmeal raisin') > t3.indexOf('Lunch') && t3.indexOf('Oatmeal raisin') < t3.indexOf('Dinner'));

await finish();
