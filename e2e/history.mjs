// Amounts by size ("2 medium"), past days that do not change, editing and removing custom foods, and damaged saved data.
import { readFileSync } from 'node:fs';
import { start } from './lib.mjs';

const { page, check, tab, finish } = await start();
const body = () => page.locator('body').innerText();
const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('fuel-data-v1')));
const button = (name) => page.getByRole('button', { name, exact: typeof name === 'string' }).filter({ visible: true }).last();
const field = (name) => page.getByLabel(name, { exact: true }).filter({ visible: true }).last();
const today = () => page.getByText('Vitamins and minerals').waitFor();
const d = new Date();
const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const old = { state: {
  foods: { 'custom:1': { id: 'custom:1', source: 'custom', name: 'Old soup', servings: [{ label: '100 g', grams: 100 }, { label: '1 serving (300 g)', grams: 300 }], per100g: { calories: 50, protein: 3, carbs: 5, fat: 2 } } },
  entries: [{ id: 'e1', date, slot: 'lunch', foodId: 'custom:1', grams: 300, loggedAt: 1 }],
}, version: 1 };
await page.addInitScript((s) => { if (!localStorage.getItem('fuel-data-v1')) localStorage.setItem('fuel-data-v1', JSON.stringify(s)); }, old);

await page.goto('http://localhost:5173/');
await page.getByRole('img', { name: 'Consumed 150 kcal' }).waitFor({ timeout: 20000 });
const s1 = await saved();
check('Data from the old version opens with the same total and is brought up to date', s1.version === 2 && Boolean(s1.state.entries[0].snapshotId));
check('A copy from before the change is kept', (await page.evaluate(() => localStorage.getItem('fuel-data-backup-v1'))) === JSON.stringify(old));

// by size
await tab('Add food');
await field('Search foods').fill('banana');
await button('Search').click();
await button(/^Open Bananas, Raw/).click();
await page.getByRole('radio', { name: '1 medium (118 g)' }).waitFor({ timeout: 8000 });
check('The usual size is picked to begin with', (await field('How many').inputValue()) === '1' && (await field('Grams').inputValue()) === '118');
check('A food that is only looked at is not saved', Object.keys((await saved()).state.foods).length === 1);
check('The food page names its source', /USDA Foundation Foods/.test(await body()));
await button('One more').click();
check('Two of them weigh twice as much', (await field('How many').inputValue()) === '2' && (await field('Grams').inputValue()) === '236');
await page.screenshot({ path: 'shots/food-size.png' });
await button(/^Add to /).click();
await today();
check('Today shows the size and the weight', /2 medium · 236 g/.test(await body()));
check('It is saved once logged', Boolean((await saved()).state.foods['usda:1105073']));
await button(/^(Edit )?.*Bananas, Raw.*236 g/i).click();
await field('How many').waitFor();
check('Editing opens with the size that was picked', (await field('How many').inputValue()) === '2');
await field('Grams').fill('100');
check('Typing a weight leaves sizes', (await page.getByLabel('How many').filter({ visible: true }).count()) === 0);
await button('Save changes').click();
await today();
check('Today then shows only the weight', !/2 medium/.test(await body()));

// a custom food is corrected; the logged day stays
await button(/Old soup.*300 g/).click();
await button('Edit this food').click();
await field('Name').waitFor();
check('The form shows the amounts per serving', (await field('Calories (kcal)').inputValue()) === '150' && (await field('Serving size (g)').inputValue()) === '300');
await field('Calories (kcal)').fill('900');
await button('Save changes').click();
await page.getByText('Check these numbers').waitFor();
check('Calories that do not fit the macros are questioned', /come to about 150 kcal, but you entered 900/.test(await body()));
await button('Save anyway').click();
await page.getByText(/numbers have changed since you logged it/).waitFor();
check('The entry keeps its old numbers and says so', /Calories\s+150 kcal/.test(await body()));
await button('Use the new numbers').click();
await page.waitForTimeout(200);
check('The new numbers can be taken over', /Calories\s+900 kcal/.test(await body()));
await button('Remove from my lists').click();
await button('Put back in my lists').waitFor();
await button('Save changes').click();
await today();
check('The day still counts a removed food', /Old soup/.test(await body()));
await tab('Add food');
await page.getByRole('heading', { name: /^Adding to / }).waitFor();
check('A removed food is not offered again', (await page.getByRole('button', { name: /^Open Old soup/ }).count()) === 0 && (await page.getByRole('button', { name: /^Open Bananas/ }).count()) === 1);

// damaged data
const broken = '{"state":{"foods":{},"entr';
await page.evaluate((b) => localStorage.setItem('fuel-data-v1', b), broken);
await page.goto('http://localhost:5173/');
await page.getByText('Your log could not be opened').waitFor({ timeout: 20000 });
await page.screenshot({ path: 'shots/recovery.png' });
await button('Try again').click();
await page.getByText('It still could not be opened.').waitFor();
check('Damaged data is reported and left alone', (await page.evaluate(() => localStorage.getItem('fuel-data-v1'))) === broken);
const [download] = await Promise.all([page.waitForEvent('download'), button('Save a copy of my data').click()]);
check('A copy can be saved', readFileSync(await download.path(), 'utf8') === broken);
await button('Start again').click();
await button('Start with an empty log').click();
await today();
check('Starting again keeps the damaged data aside', (await page.evaluate(() => Object.entries(localStorage).find(([k]) => k.startsWith('fuel-data-set-aside-v1:'))?.[1])) === broken);
await finish();
