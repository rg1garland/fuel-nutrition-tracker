// The merged Today screen: four meal rows, one Add button, day switching, locked past days.
import { start } from './lib.mjs';

const { page, check, finish } = await start();
const body = () => page.locator('body').innerText();
const addBtn = () => page.getByRole('button', { name: /^Add food to / });

await page.goto('http://localhost:5173/');
await addBtn().waitFor({ timeout: 20000 });

const t0 = await body();
check('Four meal rows are shown, empty ones collapsed', ['Breakfast', 'Lunch', 'Dinner', 'Snacks'].every((m) => new RegExp(m).test(t0)) && (t0.match(/Nothing yet\./g) ?? []).length === 0);
await page.getByRole('button', { name: 'Select Snacks' }).click();
check('A meal row opens on tap', (await page.locator('body').innerText()).includes('Nothing yet.'));
await page.getByRole('button', { name: 'Select Snacks' }).click();
check('The three energy circles are shown', ['Consumed', 'Expended', 'Left of goal'].every((w) => t0.includes(w)) && (await page.getByRole('img', { name: /^Consumed 0 kcal/ }).count()) === 1);
check('Left of goal is the goal minus eaten', /Left of goal: \d+ kcal/.test(await page.getByRole('img', { name: /^Left of goal/ }).getAttribute('aria-label')));
check('Expended asks for details when there is no profile', (await page.getByRole('img', { name: /^Expended: add your details/ }).count()) === 1);
await page.getByRole('button', { name: 'Next summary' }).click();
check('Summary pager shows macro circles', (await page.getByRole('img', { name: /^Protein / }).count()) === 1);
await page.getByRole('button', { name: 'Previous summary' }).click();
check('There is no separate Add food or Meals tab', (await page.getByRole('tab', { name: /^(Add food|Meals)$/ }).count()) === 0);

// the Add button lives in the tab bar, centred, and stays put when the page scrolls
const box = await addBtn().boundingBox();
check('Add button is centred in the tab bar', Math.abs(box.x + box.width / 2 - 195) <= 4 && box.y > 700);
await page.mouse.move(195, 400);
await page.mouse.wheel(0, 1500);
await page.waitForTimeout(300);
const box2 = await addBtn().boundingBox();
check('Add button stays in place after scrolling', Math.abs(box2.y - box.y) < 1 && Math.abs(box2.x - box.x) < 1);
await page.mouse.wheel(0, -3000);
await page.getByRole('tab', { name: 'Settings' }).click();
await addBtn().click();
await page.getByRole('heading', { name: /^Adding to / }).waitFor();
check('Add button works from other tabs too', true);
await page.goBack();
await page.getByRole('tab', { name: 'Today' }).click();

// the Add button follows the meal selected last
await page.getByRole('button', { name: 'Select Dinner' }).click();
check('Add button names the selected meal', (await addBtn().getAttribute('aria-label')) === 'Add food to Dinner');
await page.getByRole('button', { name: 'Add to Lunch' }).click();
await page.getByRole('heading', { name: /^Adding to Lunch/ }).waitFor();
check('The plus on a meal opens Add for that meal', true);
await page.goBack();
await page.getByRole('button', { name: 'Select Lunch' }).click();
await addBtn().click();
await page.getByRole('heading', { name: /^Adding to Lunch/ }).waitFor();
check('Add screen opens on the selected meal', true);
await page.getByRole('button', { name: 'Create a custom food' }).click();
await page.getByLabel('Name', { exact: true }).fill('Lunch wrap');
await page.getByLabel('Calories (kcal)').last().fill('450');
await page.getByRole('button', { name: 'Save food' }).click();
await page.getByRole('button', { name: /^Add to Lunch/ }).click();
await page.getByText('Vitamins and minerals').waitFor();
check('Food lands in the meal that was selected', /Lunch wrap/.test(await body()) && (await body()).indexOf('Lunch wrap') > (await body()).indexOf('Lunch'));
check('That meal is still the selected one', (await addBtn().getAttribute('aria-label')) === 'Add food to Lunch');

// a past day is locked
await page.getByRole('button', { name: 'Previous day' }).click();
await page.getByText('This day is over, so it is locked.').waitFor();
check('Yesterday is locked', (await addBtn().count()) === 0 && (await page.getByRole('button', { name: /^Edit / }).count()) === 0);
await page.getByRole('button', { name: 'Unlock this day' }).click();
await addBtn().waitFor();
check('Unlock lets you add to that day', true);
await addBtn().click();
await page.getByRole('button', { name: 'Create a custom food' }).click();
await page.getByLabel('Name', { exact: true }).fill('Late snack');
await page.getByLabel('Calories (kcal)').last().fill('120');
await page.getByRole('button', { name: 'Save food' }).click();
await page.getByRole('button', { name: 'Add to Lunch' }).click();
await page.getByText('Vitamins and minerals').waitFor();
check('Food added while unlocked goes on that day', /Late snack/.test(await body()) && (await page.getByRole('button', { name: 'Back to today' }).count()) === 1);

// moving to another day locks it again, and the food is not on today
await page.getByRole('button', { name: 'Next day' }).click();
check('Today does not have the other day\'s food', !/Late snack/.test(await body()) && /Lunch wrap/.test(await body()));
await page.getByRole('button', { name: 'Previous day' }).click();
await page.getByText('This day is over, so it is locked.').waitFor();
check('Leaving a day locks it again', (await addBtn().count()) === 0 && /Late snack/.test(await body()));
await page.getByRole('button', { name: 'Back to today' }).click();
await addBtn().waitFor();
check('Back to today works', (await page.getByRole('button', { name: 'Back to today' }).count()) === 0);

// tomorrow can be planned
await page.getByRole('button', { name: 'Next day' }).click();
check('Future days are not locked', (await addBtn().count()) === 1 && (await page.getByText('This day is over').count()) === 0);

await finish();
