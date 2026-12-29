import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { start } from './lib.mjs';

mkdirSync('shots', { recursive: true });
const tcx = (cal, id) => `<?xml version="1.0"?><TrainingCenterDatabase><Activities><Activity Sport="Running"><Id>${new Date().toISOString()}</Id><Lap><TotalTimeSeconds>${id}</TotalTimeSeconds><DistanceMeters>5000</DistanceMeters><Calories>${cal}</Calories></Lap></Activity></Activities></TrainingCenterDatabase>`;
writeFileSync(join(tmpdir(), 'run1.tcx'), tcx(350, 1800));
writeFileSync(join(tmpdir(), 'run2.tcx'), tcx(500, 2400));

let failed = 0;
const results = [];
async function run(plan) {
  const { page, check, tab, finish } = await start({ width: 390, height: 844 }, 'light');
  const ok = (name, v) => { check(`${plan}: ${name}`, v); if (!v) failed++; };
  const body = () => page.locator('body').innerText();
  const email = `${plan}${Date.now()}@example.com`;
  await page.goto('http://localhost:5173/');
  await page.getByRole('button', { name: /^Add food to / }).waitFor({ timeout: 20000 });
  await tab('Add food');
  await page.getByLabel('Search foods').fill('oats');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await page.getByRole('button', { name: /Open Oats, Rolled/ }).click();
  await page.getByLabel('Grams').fill('50');
  await page.getByRole('button', { name: /^Add to (Breakfast|Lunch|Dinner|Snacks)$/ }).click();
  await page.getByText('Vitamins and minerals').waitFor();
  if (plan !== 'free') {
    await tab('Settings');
    await page.getByRole('radio', { name: 'Create account' }).click();
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password', { exact: true }).fill('training-password-123');
    await page.getByRole('checkbox', { name: /or older/ }).click();
    await page.getByRole('checkbox', { name: /read the privacy policy/ }).click();
    await page.getByRole('button', { name: 'Create account' }).last().click();
    await page.getByText(`Signed in as ${email}`).waitFor({ timeout: 10000 });
    await fetch(`http://localhost:8790/__test/grant?email=${encodeURIComponent(email)}&plan=${plan}`);
    await page.getByRole('button', { name: 'Refresh my plan' }).click();
    await page.getByText(plan === 'pro' ? 'Pro plan' : 'Athlete plan').first().waitFor({ timeout: 10000 });
    await tab('Train');
    for (const f of [join(tmpdir(), 'run1.tcx'), join(tmpdir(), 'run2.tcx')]) {
      const c = page.waitForEvent('filechooser');
      await page.getByRole('button', { name: 'Import .fit or .tcx file' }).click();
      await (await c).setFiles(f);
      await page.getByText('Added 1 workout.').waitFor();
      await page.waitForTimeout(200);
    }
  } else {
    await tab('Train');
  }
  await page.waitForTimeout(400);
  await page.screenshot({ path: `shots/training-${plan}-train.png`, fullPage: true });
  const rep = await body();
  await tab('Report');
  await page.getByText('Light day so far').waitFor();
  const repTab = await body();
  await page.screenshot({ path: `shots/training-${plan}-report.png`, fullPage: true });
  if (plan === 'free') ok('import is locked', /part of Pro and Athlete/i.test(rep));
  if (plan === 'pro') ok('two workouts listed, goal not changed', /Running · 30 min/.test(rep) && /Running · 40 min/.test(rep) && /does not change automatically/.test(repTab));
  if (plan === 'athlete') ok('report says goal includes +430 kcal', /Your goal today includes \+430 kcal/.test(repTab));
  await tab('Today');
  await page.waitForTimeout(400);
  await page.screenshot({ path: `shots/training-${plan}-today.png`, fullPage: true });
  const today = await body();
  if (plan === 'athlete') ok('Today goal is 2430 with a training note', /GOAL 2430 KCAL/.test(today) && /includes \+430 kcal for training today/.test(today));
  else ok('Today goal stays 2000', /GOAL 2000 KCAL/.test(today) && !/for training today/.test(today));
  await finish();
}
// finish() exits the process, so run each plan in its own process
const plan = process.argv[2];
await run(plan);
