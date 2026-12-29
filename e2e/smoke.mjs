import { start } from './lib.mjs';

const { page, check, tab, finish } = await start();
const body = () => page.locator('body').innerText();
await page.goto('http://localhost:5173/');
await page.getByRole('button', { name: /^Add food to / }).waitFor({ timeout: 20000 });
check('Empty Today shows the first-food prompt', true);

// search and log a USDA food
await tab('Add food');
await page.getByLabel('Search foods').fill('oats');
await page.getByRole('button', { name: 'Search', exact: true }).click();
await page.getByRole('button', { name: /Open Oats, Rolled/ }).waitFor();
check('Search opens its own results screen', /search-results/.test(page.url()) && /Results for "oats"/.test(await body()) && /foods? found/.test(await body()));
await page.getByRole('button', { name: /Open Oats, Rolled/ }).click();
await page.getByText('Nutrition facts').waitFor();
await page.getByLabel('Grams').fill('50');
check('Nutrition scales with grams', /190 kcal/.test(await body()), (await body()).match(/Calories\s*\n?\s*\d+ kcal/)?.[0]);
await page.getByRole('radio', { name: 'Breakfast' }).click();
await page.getByRole('button', { name: 'Add to Breakfast' }).click();
await page.getByText('Vitamins and minerals').waitFor();
let t = await body();
check('Logged food appears under Breakfast on Today', /Breakfast/.test(t) && /Oats, Rolled/.test(t) && /GOAL 2000 KCAL/.test(t) && (await page.getByRole("img", { name: "Consumed 190 kcal" }).count()) === 1);
check('Iron is counted, vitamin C is not', /Iron\s*\n?\s*2\.15 mg/.test(t) && /Vitamin C\s*\n?\s*not counted/.test(t));

// barcode lookup
await tab('Add food');
await page.getByRole('button', { name: 'Scan a barcode' }).waitFor();
check('Barcode is an icon beside the search box', (await page.getByRole('button', { name: 'Scan a barcode' }).count()) === 1 && (await page.getByLabel('Barcode number').count()) === 0);
await page.getByRole('button', { name: 'Scan a barcode' }).click();
await page.getByRole('button', { name: 'Type the number instead' }).click();
await page.getByLabel('Barcode number').fill('3017620422003');
await page.getByRole('button', { name: 'Look up barcode' }).click();
await page.getByRole('heading', { name: 'Hazelnut spread' }).waitFor();
check('Barcode lookup opens the product', true);
await page.getByRole('button', { name: 'Add to favorites' }).click();
check('Favorite toggles', await page.getByRole('button', { name: 'Remove from favorites' }).isVisible());
await page.getByRole('radio', { name: '1 serving (15 g)' }).click();
await page.getByRole('button', { name: /^Add to (Breakfast|Lunch|Dinner|Snacks)$/ }).click();
await page.getByText('Vitamins and minerals').waitFor();

// unknown barcode
await tab('Add food');
await page.getByRole('button', { name: 'Scan a barcode' }).click();
await page.getByRole('button', { name: 'Type the number instead' }).click();
await page.getByLabel('Barcode number').fill('99999999');
await page.getByRole('button', { name: 'Look up barcode' }).click();
await page.getByText('No product found for that barcode').waitFor();
check('Unknown barcode says so', true);
await page.getByLabel('Search foods').fill('');
check('Favorites are listed on Add food', await page.getByRole('button', { name: /Open Hazelnut spread/ }).isVisible());

// custom food
await page.getByRole('button', { name: 'Create a custom food' }).click();
await page.getByLabel('Name', { exact: true }).fill('Chicken rice bowl');
await page.getByLabel('Serving size (g)').fill('400');
await page.getByLabel('Calories (kcal)').fill('600');
await page.getByLabel('Protein (g)').fill('45');
await page.getByRole('button', { name: 'Save food' }).click();
await page.getByText('Nutrition facts').waitFor();
await page.getByRole('radio', { name: 'Dinner' }).click();
await page.getByRole('button', { name: 'Add to Dinner' }).click();
await page.getByText('Vitamins and minerals').waitFor();
t = await body();
check('Custom food logged with its calories', /Chicken rice bowl/.test(t) && /600 kcal/.test(t));

// edit and remove an entry
await page.getByRole('button', { name: 'Edit Chicken rice bowl' }).click();
await page.getByLabel('Grams').fill('200');
await page.getByRole('button', { name: 'Save changes' }).click();
await page.getByText('Vitamins and minerals').waitFor();
check('Editing grams halves the calories', /300 kcal/.test(await body()));
await page.getByRole('button', { name: 'Edit Chicken rice bowl' }).click();
await page.getByRole('button', { name: 'Remove from log' }).click();
await page.getByText('Vitamins and minerals').waitFor();
check('Removing an entry works', (await page.getByRole('button', { name: /^Edit Chicken rice bowl/ }).count()) === 0);

// saved meals live on the Add screen now
await tab('Add food');
await page.getByRole('button', { name: 'New saved meal' }).click();
await page.getByLabel('Meal name').fill('Morning combo');
await page.getByRole('checkbox', { name: 'Oats, Rolled' }).click();
await page.getByRole('checkbox', { name: 'Hazelnut spread' }).click();
await page.getByRole('button', { name: 'Save meal' }).click();
await page.getByRole('radio', { name: 'Snacks' }).click();
await page.getByRole('button', { name: /Log Morning combo to Snacks/ }).click();
await page.getByText('Vitamins and minerals').waitFor();
t = await body();
check('Saved meal logs every item to the chosen meal', /Snacks/.test(t) && /Morning combo/.test(t) && /Oats, Rolled/.test(t));

// settings: profile personalizes targets and daily values
await tab('Settings');
await page.getByRole('radio', { name: 'Female' }).click();
await page.getByLabel('Age').fill('35');
await page.getByLabel('Weight (kg)').fill('65');
await page.getByLabel('Height (cm)').fill('165');
await page.getByRole('radio', { name: /Moderate exercise/ }).click();
await page.getByRole('radio', { name: 'Maintain' }).click();
await page.getByRole('button', { name: 'Save and set my targets' }).click();
await page.getByText(/Your daily targets are now 2090 kcal/).waitFor();
check('Profile sets calorie targets (2090 kcal)', true);
check('Targets field updated', (await page.getByLabel('Calories (kcal)').inputValue()) === '2090');

// priority nutrients
await page.getByRole('checkbox', { name: 'Zinc' }).click();
await page.getByRole('checkbox', { name: 'Magnesium' }).click();
for (const n of ['Calcium', 'Iron', 'Vitamin D']) await page.getByRole('checkbox', { name: n }).click();
const sixth = page.getByRole('checkbox', { name: 'Potassium' });
check('Sixth pick is disabled', (await sixth.getAttribute('aria-disabled')) === 'true');
await tab('Today');
await page.getByText('Vitamins and minerals').last().waitFor();
t = (await body()).split('Vitamins and minerals')[1].split('The Free plan shows')[0];
check('Picked nutrients come first, in order, and personalized text shows', t.indexOf('Zinc') < t.indexOf('Magnesium') && t.indexOf('Magnesium') < t.indexOf('Fiber') && /for your age and sex/.test(t));
check('Free plan adds a pinned nutrient outside its core set', /Zinc\s*\n4\.72 mg · 59%/.test(t) && !/Selenium/.test(t));

// theme
await tab('Settings');
await page.getByRole('radio', { name: 'Dark' }).click();
await page.waitForTimeout(300);
const bg = await page.evaluate(() => [...document.querySelectorAll('div')].map((d) => getComputedStyle(d).backgroundColor).includes('rgb(28, 35, 35)'));
check('Dark theme applies a dark background', bg);

// persistence
await page.reload();
await page.getByText('Appearance').or(page.getByText('Nothing logged')).first().waitFor({ timeout: 20000 });
await tab('Settings');
check('Settings survive a reload', (await page.getByRole('radio', { name: 'Dark' }).getAttribute('aria-checked')) === 'true' && (await page.getByRole('checkbox', { name: 'Zinc' }).getAttribute('aria-checked')) === 'true');
await tab('Today');
await page.getByText('Vitamins and minerals').last().waitFor();
check('Log survives a reload', /Oats, Rolled/.test(await body()));
await finish();
