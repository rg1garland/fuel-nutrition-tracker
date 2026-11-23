import { start } from './lib.mjs';
import { mkdirSync } from 'node:fs';
mkdirSync('shots', { recursive: true });
for (const scheme of ['light', 'dark']) {
  const { page, tab, finish } = await start({ width: 390, height: 844 }, scheme);
  await page.goto('http://localhost:5173/');
  await page.getByRole('button', { name: /^Add food to / }).waitFor({ timeout: 20000 });
  await tab('Add food');
  await page.getByLabel('Search foods').fill('oats');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await page.getByRole('button', { name: /Open Oats, Rolled/ }).click();
  await page.getByText('Nutrition for this amount').waitFor();
  await page.getByLabel('Grams').fill('60');
  await page.screenshot({ path: `shots/${scheme}-food.png` });
  await page.getByRole('radio', { name: 'Breakfast' }).click();
  await page.getByRole('button', { name: 'Log to Breakfast' }).click();
  await page.getByText('Vitamins and minerals').waitFor();
  await page.screenshot({ path: `shots/${scheme}-today.png` });
  await tab('Settings'); await page.waitForTimeout(300);
  await page.screenshot({ path: `shots/${scheme}-settings.png` });
  await tab('Add food'); await page.waitForTimeout(300);
  await page.screenshot({ path: `shots/${scheme}-add.png` });
  await page.context().browser().close();
}
