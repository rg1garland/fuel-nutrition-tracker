import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { start } from './lib.mjs';

const { page, check, tab, finish } = await start();
const body = () => page.locator('body').innerText();
const email = `report${Date.now()}@example.com`;
const tcx = `<?xml version="1.0"?><TrainingCenterDatabase><Activities><Activity Sport="Running"><Id>${new Date().toISOString()}</Id><Lap><TotalTimeSeconds>1800</TotalTimeSeconds><DistanceMeters>5000</DistanceMeters><Calories>350</Calories></Lap></Activity></Activities></TrainingCenterDatabase>`;
writeFileSync(join(tmpdir(), 'run.tcx'), tcx);
writeFileSync(join(tmpdir(), 'bad.txt'), 'not a workout');

await page.goto('http://localhost:5173/');
await page.getByRole('button', { name: /^Add food to / }).waitFor({ timeout: 20000 });
await tab('Report');
await page.getByText('Nothing logged yet').waitFor();
check('Empty report invites logging', true);
await tab('Train');
await page.getByText(/Importing \.fit or \.tcx files/).waitFor();
check('File import is locked on Free', true);

// log oats, then see the report
await tab('Add food');
await page.getByLabel('Search foods').fill('oats');
await page.getByRole('button', { name: 'Search', exact: true }).click();
await page.getByRole('button', { name: /Open Oats, Rolled/ }).click();
await page.getByLabel('Grams').fill('50');
await page.getByRole('button', { name: /^Add to (Breakfast|Lunch|Dinner|Snacks)$/ }).click();
await page.getByText('Vitamins and minerals').waitFor();
await tab('Report');
await page.getByText('Light day so far').waitFor();
let t = await body();
check('Report comments on calories and protein', /190 of 2000 kcal/.test(t) && /Protein is 7 of 100 g/.test(t));
check('Report carries the wellness disclaimer', /not medical advice/.test(t));

// upgrade through the account flow, then import
await tab('Settings');
await page.getByRole('radio', { name: 'Create account' }).click();
await page.getByLabel('Email').fill(email);
await page.getByLabel('Password', { exact: true }).fill('report-password-123');
await page.getByRole('checkbox', { name: /or older/ }).click();
await page.getByRole('checkbox', { name: /read the privacy policy/ }).click();
await page.getByRole('button', { name: 'Create account' }).last().click();
await page.getByText(`Signed in as ${email}`).waitFor({ timeout: 10000 });
await fetch(`http://localhost:8790/__test/grant?email=${encodeURIComponent(email)}&plan=pro`);
await page.getByRole('button', { name: 'Refresh my plan' }).click();
await page.getByText('Pro plan').first().waitFor({ timeout: 10000 });
await tab('Train');
await page.getByRole('button', { name: 'Import .fit or .tcx file' }).waitFor();
check('Import unlocks on Pro', true);

const chooser = page.waitForEvent('filechooser');
await page.getByRole('button', { name: 'Import .fit or .tcx file' }).click();
await (await chooser).setFiles(join(tmpdir(), 'bad.txt'));
await page.getByText(/Use a .fit or .tcx file/).waitFor();
check('A wrong file gets a clear message', true);

const chooser2 = page.waitForEvent('filechooser');
await page.getByRole('button', { name: 'Import .fit or .tcx file' }).click();
await (await chooser2).setFiles(join(tmpdir(), 'run.tcx'));
await page.getByText('Added 1 workout.').waitFor();
t = await body();
check('Workout summary is listed', /Running · 30 min · 5\.0 km · 350 kcal/.test(t));
await tab('Report');
await page.getByText(/does not change automatically/).waitFor();
check('Report mentions training without changing the goal', true);
await tab('Train');

const chooser3 = page.waitForEvent('filechooser');
await page.getByRole('button', { name: 'Import .fit or .tcx file' }).click();
await (await chooser3).setFiles(join(tmpdir(), 'run.tcx'));
await page.getByText('Those workouts were already imported.').waitFor();
check('Importing the same file again adds nothing', true);

await page.reload();
await page.getByRole('tab', { name: 'Train' }).or(page.getByRole('link', { name: 'Train' })).first().click();
await page.getByText(/Running · 30 min/).waitFor({ timeout: 15000 });
check('Workouts survive a reload', true);

await page.getByRole('button', { name: 'Remove Running workout' }).click();
await page.getByText(/Workouts this week: 0 min/).waitFor();
check('Workout can be removed', true);
await finish();
