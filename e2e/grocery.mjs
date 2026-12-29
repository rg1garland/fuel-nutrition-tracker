import { readFile } from 'node:fs/promises';
import { start } from './lib.mjs';

const { page, check, finish } = await start({ width: 390, height: 844 });
const body = () => page.locator('body').innerText();
const food = (id, name) => ({ id, source: 'usda', quality: 'verified', name, servings: [{ label: '100 g', grams: 100 }], per100g: { calories: 380, protein: 13, carbs: 67, fat: 7 } });
const state = {
  foods: { 'usda:1': food('usda:1', 'Oats') },
  meals: [{ id: 'meal-1', name: 'Breakfast bowl', items: [{ foodId: 'usda:1', grams: 80 }], createdAt: Date.now() }],
};
await page.addInitScript((s) => { try { localStorage.setItem('fuel-data-v1', JSON.stringify({ state: s, version: 1 })); } catch {} }, state);

await page.goto(process.env.E2E_WEB_URL ?? 'http://localhost:5173/');
await page.getByRole('button', { name: 'Grocery list' }).click();
await page.getByRole('heading', { name: 'Grocery list' }).waitFor();

await page.getByLabel('Item name').fill('Oats');
await page.getByLabel('Amount').first().fill('1200');
await page.getByLabel('Unit').first().fill('g');
await page.getByRole('button', { name: 'Add item', exact: true }).click();
await page.getByRole('button', { name: 'Add Breakfast bowl' }).click();
await page.getByText('1280 g · Oats').waitFor();
check('Saved meal ingredients combine with hand-entered items', /1280 g · Oats/.test(await body()));
check('Weekly nutrition shows totals, daily averages and goal comparison', /Week 4864 kcal/.test(await body()) && /Avg 695 \/ 2000 kcal\/day/.test(await body()));

await page.getByLabel('Item name').fill('Hazelnut spread');
await page.getByLabel('Amount').first().fill('350');
await page.getByLabel('Unit').first().fill('g');
await page.getByRole('button', { name: 'Add item', exact: true }).click();
check('Items without a food match are marked unestimated', /1 of 2 items estimated/.test(await body()) && /Unestimated items need a food match/.test(await body()));
const findButtons = page.getByRole('button', { name: 'Find product' });
await findButtons.first().click();
await page.getByRole('button', { name: 'Choose product Quick oats, dry' }).waitFor();
await page.getByRole('button', { name: 'Choose product Quick oats, dry' }).click();
check('Cart identifies USDA Branded product sources', /Source: USDA Branded/.test(await body()));
await page.getByLabel('Package amount').fill('500');
await page.getByLabel('Package unit').fill('g');
await page.getByRole('button', { name: 'Save package size' }).first().click();
await page.getByText('Buy 3 packages').waitFor();
check('Branded product without net size accepts a manual package size', /Buy 3 packages/.test(await body()));

await page.getByRole('button', { name: 'Find product' }).last().click();
await page.getByRole('button', { name: 'Choose product Hazelnut spread' }).waitFor();
await page.getByRole('button', { name: 'Choose product Hazelnut spread' }).click();
check('Cart identifies Open Food Facts product sources', /Source: Open Food Facts/.test(await body()));
check('Matched products contribute to the nutrition estimate', /2 of 2 items estimated/.test(await body()));
await page.getByText('Package size: 400 g').waitFor();
await page.getByText('Buy 1 package').waitFor();
check('Open Food Facts net package size is used for package estimates', /Package size: 400 g/.test(await body()) && /Buy 1 package/.test(await body()));

await page.getByRole('checkbox', { name: '1280 g · Oats' }).click();
check('Aisle groups and check-off are available', /Pantry/.test(await body()) && /Other/.test(await body()));
await page.getByRole('button', { name: 'Share text list' }).click();
await page.getByRole('heading', { name: 'Copy or share this text' }).waitFor();
check('Shareable text preview includes cart selections', /Quick oats, dry/.test(await body()) && /Hazelnut spread/.test(await body()));

const downloadPromise = page.waitForEvent('download');
await page.getByRole('button', { name: 'Export CSV' }).click();
const download = await downloadPromise;
const path = await download.path();
const csv = path ? await readFile(path, 'utf8') : '';
check('CSV downloads with item, product and package-count columns', download.suggestedFilename() === 'fuel-grocery-list.csv' && /packages_needed/.test(csv) && /Quick oats, dry/.test(csv) && /Hazelnut spread/.test(csv));

await finish();
