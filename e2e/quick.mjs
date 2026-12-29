// Suggestions while typing, one-tap repeat, remembered amounts, undo, copy from yesterday, custom foods list, meal editing.
import { start } from './lib.mjs';

const { page, check, tab, finish } = await start();
const body = () => page.locator('body').innerText();
const button = (name) => page.getByRole('button', { name, exact: typeof name === 'string' }).filter({ visible: true }).last();
const field = (name) => page.getByLabel(name, { exact: true }).filter({ visible: true }).last();
const today = () => page.getByText('Vitamins and minerals').waitFor();
const entries = () => page.evaluate(() => JSON.parse(localStorage.getItem('fuel-data-v1')).state.entries);
const key = (off) => { const d = new Date(); d.setDate(d.getDate() + off); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const food = (id, name, extra = {}) => ({ id, source: 'custom', name, servings: [{ label: '100 g', grams: 100 }, { label: '1 large (50 g)', grams: 50 }], per100g: { calories: 140, protein: 12, carbs: 1, fat: 10 }, ...extra });
const state = {
  foods: Object.fromEntries([food('custom:egg', 'Farm egg'), ...[1, 2, 3, 4, 5, 6].map((n) => food(`custom:${n}`, `Recipe ${n}`)), food('custom:gone', 'Gone stew', { archived: true })].map((f) => [f.id, f])),
  entries: [
    { id: 'y1', date: key(-1), slot: 'breakfast', foodId: 'custom:egg', grams: 100, serving: { label: '1 large (50 g)', grams: 50, count: 2 }, loggedAt: Date.now() - 86400_000 },
    { id: 'y2', date: key(-1), slot: 'breakfast', foodId: 'custom:1', grams: 80, loggedAt: Date.now() - 86400_000 - 1 },
  ],
  meals: [{ id: 'm1', name: 'Combo', items: [{ foodId: 'custom:egg', grams: 50 }, { foodId: 'custom:2', grams: 60 }], createdAt: 1 }],
};
await page.addInitScript((s) => { if (!localStorage.getItem('fuel-data-v1')) localStorage.setItem('fuel-data-v1', JSON.stringify({ state: s, version: 1 })); }, state);
const asked = [];
page.on('request', (r) => { if (r.url().includes('/api/foods/search')) asked.push(r.url()); });

await page.goto('http://localhost:5173/');
await button(/^Add food to /).waitFor({ timeout: 20000 });

// copy a meal from yesterday, then take it back
if ((await button(/^Add food to /).getAttribute('aria-label')) !== 'Add food to Breakfast') await button('Select Breakfast').click();
await button('Copy Breakfast from yesterday').click();
await page.getByText('Added 2 foods to Breakfast.').waitFor();
check('Yesterday\'s meal is copied with its sizes', /2 large · 100 g/.test(await body()) && (await entries()).filter((e) => e.date === key(0)).length === 2);
await page.screenshot({ path: 'shots/copy-undo.png' });
await button('Undo').click();
await page.waitForTimeout(200);
check('Undo takes the copy back', (await entries()).length === 2 && (await button('Copy Breakfast from yesterday').count()) === 1);

// one tap from the lists
await tab('Add food');
await field('Search foods').waitFor();
await page.waitForTimeout(300);
check('The search box is ready to type in', await page.evaluate(() => document.activeElement?.getAttribute('aria-label') === 'Search foods'));
await page.screenshot({ path: 'shots/add-food.png', fullPage: true });
check('Custom foods are listed, removed ones are not', /Custom foods/i.test(await body()) && (await button('Show all 7 custom foods').count()) === 1 && !/Gone stew/.test(await body()));
await page.getByRole('button', { name: 'Quick add Farm egg, 2 large, 100 g, to Breakfast' }).first().click();
await page.getByText(/^Added Farm egg, 2 large · 100 g, to Breakfast\.$/).waitFor();
const got = (await entries()).at(-1);
check('The plus logs last time\'s amount and stays on the screen', got.date === key(0) && got.grams === 100 && got.serving.count === 2 && (await field('Search foods').isVisible()));

// removed foods can be put back
await button('Show removed foods (1)').click();
await button(/^Open Gone stew/).click();
await button('Put back in my lists').click();
await page.goBack();
await button('Show all 8 custom foods').click();
check('A removed food can be put back', (await page.getByRole('button', { name: /^Open Gone stew/ }).count()) === 1);

// suggestions
await field('Search foods').pressSequentially('banan', { delay: 30 });
await button(/^Open Bananas, Raw/).waitFor({ timeout: 5000 });
check('Everyday foods are suggested while typing', /Everyday foods/i.test(await body()));
check('Typing only asks the local catalog', asked.length > 0 && asked.length <= 3 && asked.every((u) => u.includes('quick=1')), asked.join(' '));
await field('Search foods').fill('farm');
await button(/^Open Farm egg/).waitFor();
check('Own foods are suggested too', /Your foods/i.test(await body()));

// the last amount is remembered on the food page
await button(/^Open Farm egg/).click();
await field('How many').waitFor();
check('A food opens with the amount used last time', (await field('How many').inputValue()) === '2' && (await field('Grams').inputValue()) === '100');
await page.goBack();
await field('Search foods').fill('');

// meals
await button(/^Edit meal Combo/).click();
await field('Meal name').waitFor();
check('Editing a meal starts from what it holds', (await field('Meal name').inputValue()) === 'Combo' && (await field('Grams of Farm egg').inputValue()) === '50');
await field('Meal name').fill('Big combo');
await field('Grams of Farm egg').fill('100');
await button('Save changes').click();
await button(/^Edit meal Big combo/).click();
await button('Delete this meal').click();
await page.getByText('Deleted Big combo.').waitFor();
await button('Undo').click();
await button(/^Edit meal Big combo/).waitFor();
check('A deleted meal can be brought back', (await page.evaluate(() => JSON.parse(localStorage.getItem('fuel-data-v1')).state.meals[0].items[0].grams)) === 100);

// removing an entry
await page.goBack();
await today();
await button(/^Edit Farm egg/).click();
await button('Remove from log').click();
await page.getByText('Removed Farm egg.').waitFor();
check('The entry is gone', (await entries()).length === 2);
await button('Undo').click();
await button(/^Edit Farm egg/).waitFor();
check('Undo puts it back', (await entries()).length === 3);
await button(/^Edit Farm egg/).click();
await button('Remove from log').click();
await page.getByText('Removed Farm egg.').waitFor();
await page.waitForTimeout(5400);
check('The offer goes away after five seconds', (await page.getByRole('button', { name: 'Undo' }).count()) === 0);
await finish();
