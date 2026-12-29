// Free plan, US units by default: the things a first-time user touches on a phone.
import { start } from './lib.mjs';

const { page, check, tab, finish } = await start({ width: 390, height: 844 }, 'light', null);
const body = () => page.locator('body').innerText();

await page.goto('http://localhost:5173/');
await page.getByRole('button', { name: /^Add food to / }).waitFor({ timeout: 20000 });

// settings: US by default, switch converts what is typed
await tab('Settings');
await page.getByLabel('Weight (lb)').waitFor();
check('Weight and height start in lb and in', (await page.getByLabel('Height (in)').count()) === 1);
await page.getByRole('radio', { name: 'Female' }).click();
await page.getByLabel('Age').fill('30');
await page.getByLabel('Weight (lb)').fill('150');
await page.getByLabel('Height (in)').fill('65');
await page.getByRole('radio', { name: /Moderate exercise/ }).click();
await page.getByRole('radio', { name: 'Maintain' }).click();
await page.getByRole('button', { name: 'Save and set my targets' }).click();
await page.getByText(/Saved\. Your daily targets/).waitFor();
check('Profile saves in US units', true);
await page.getByRole('radio', { name: /^Metric/ }).click();
check('Switching to metric converts weight and height', (await page.getByLabel('Weight (kg)').inputValue()) === '68' && (await page.getByLabel('Height (cm)').inputValue()) === '165.1');
await page.getByRole('radio', { name: /^US/ }).click();
check('Switching back restores the numbers', (await page.getByLabel('Weight (lb)').inputValue()) === '150' && (await page.getByLabel('Height (in)').inputValue()) === '65');
await page.getByLabel('Weight (lb)').fill('20');
await page.getByRole('button', { name: 'Save and set my targets' }).click();
check('Out-of-range weight is explained in pounds', /weight 67 to 881 lb/.test(await body()));

// custom food, logged in ounces
await tab('Add food');
await page.getByRole('button', { name: 'Check food database connection' }).click();
await page.getByText(/Fuel server connected.*USDA: connected.*Open Food Facts: connected/).waitFor({ timeout: 15000 });
check('Connection check reports the food server and USDA status', true);
await page.getByRole('button', { name: 'Create a custom food' }).click();
await page.getByLabel('Name', { exact: true }).fill('Test bar');
await page.getByLabel('Calories (kcal)').last().fill('200');
await page.getByRole('button', { name: 'Save food' }).click();
await page.getByLabel('Ounces').waitFor();
check('Amount defaults to a serving shown in ounces', (await page.getByLabel('Ounces').inputValue()) === '3.53');
check('The serving shown in ounces is still the exact 100 g', (await page.getByRole('radio', { name: '1 serving (100 g)' }).getAttribute('aria-checked')) === 'true');
await page.getByRole('radio', { name: 'Dinner' }).click();
await page.getByRole('button', { name: 'Add to Dinner' }).click();
await page.getByText('Test bar').first().waitFor();
check('Today shows the amount in ounces', /3\.53 oz/.test(await body()));

// move to another meal
await page.getByRole('button', { name: /^Edit Test bar/ }).click();
await page.getByRole('radio', { name: 'Breakfast' }).click();
await page.getByRole('button', { name: 'Save changes' }).click();
await page.getByText('Vitamins and minerals').waitFor();
const moved = await body();
check('Food moved to Breakfast from its own screen', moved.indexOf('Test bar') > moved.indexOf('Breakfast') && moved.indexOf('Test bar') < moved.indexOf('Lunch'));

// Train on the Free plan
await tab('Train');
await page.getByText('Start here').waitFor();
await page.getByRole('button', { name: 'Add your first training session' }).click();
await page.getByRole('button', { name: 'Add to plan' }).click();
await page.getByText(/^Added /).waitFor();
check('Free user can add a planned session', true);
await page.goBack();
await tab('Train');
await page.getByRole('button', { name: 'Add a race' }).click();
await page.getByLabel('Race name').fill('Test 10K');
await page.getByRole('radio', { name: 'In 8 weeks' }).click();
await page.getByRole('button', { name: 'Save race' }).click();
await page.getByText('Test 10K').first().waitFor();
check('Free user can add a race', true);
await page.getByRole('button', { name: 'Log workout' }).click();
await page.getByText(/Logged 45 minutes of running/).waitFor();
check('Free user can log a workout by hand', true);
check('File import is still marked Pro', /Importing \.fit or \.tcx files/.test(await body()) && (await page.getByRole('button', { name: /Import \.fit/ }).count()) === 0);

await finish();
