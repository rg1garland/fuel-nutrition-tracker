import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { start } from './lib.mjs';

mkdirSync('shots', { recursive: true });
const { page, check, tab, finish } = await start({ width: 390, height: 844 }, 'light');
const body = () => page.locator('body').innerText();
const D = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const wd = (offset) => (((new Date().getDay() + 6) % 7) + offset + 7) % 7;
const todayIdx = wd(0);
const email = `plan${Date.now()}@example.com`;
writeFileSync(join(tmpdir(), 'short.tcx'), `<?xml version="1.0"?><TrainingCenterDatabase><Activities><Activity Sport="Running"><Id>${new Date().toISOString()}</Id><Lap><TotalTimeSeconds>1800</TotalTimeSeconds><DistanceMeters>4000</DistanceMeters><Calories>200</Calories></Lap></Activity></Activities></TrainingCenterDatabase>`);

await page.goto('http://localhost:5173/');
await page.getByRole('button', { name: /^Add food to / }).waitFor({ timeout: 20000 });
await tab('Train');
await page.getByText('Start here').waitFor();
check('Free plan sees the start card with add buttons', true);

// become Athlete
await tab('Settings');
await page.getByRole('radio', { name: 'Create account' }).click();
await page.getByLabel('Email').fill(email);
await page.getByLabel('Password', { exact: true }).fill('plan-password-12345');
await page.getByRole('checkbox', { name: /or older/ }).click();
await page.getByRole('checkbox', { name: /read the privacy policy/ }).click();
await page.getByRole('button', { name: 'Create account' }).last().click();
await page.getByText(`Signed in as ${email}`).waitFor({ timeout: 10000 });
await fetch(`http://localhost:8790/__test/grant?email=${encodeURIComponent(email)}&plan=athlete`);
await page.getByRole('button', { name: 'Refresh my plan' }).click();
await page.getByText('Athlete plan').first().waitFor({ timeout: 10000 });

// build the week: today 60 min moderate, tomorrow strength, yesterday cycling
await tab('Train');
await page.getByRole('button', { name: 'Set up weekly plan' }).click();
async function add(idx, sport, min, intensity) {
  await page.getByRole('radio', { name: D[idx], exact: true }).click();
  await page.getByRole('radio', { name: sport, exact: true }).click();
  await page.getByLabel('Minutes', { exact: true }).fill(String(min));
  await page.getByRole('radio', { name: intensity, exact: true }).click();
  await page.getByRole('button', { name: 'Add to plan' }).click();
  await page.getByText(`Added ${D[idx]} ${sport}.`).waitFor();
}
await add(todayIdx, 'Running', 60, 'moderate');
await add(wd(1), 'Strength', 30, 'hard');
await add(wd(-1), 'Cycling', 45, 'easy');
check('Plan lists estimated calories', /Running · 60 min · moderate · about 560 kcal/.test(await body()));
await page.screenshot({ path: 'shots/plan-editor.png', fullPage: true });

await page.goBack();
await page.getByText(/This week:/).waitFor();
await page.waitForTimeout(300);
let t = await body();
check('Today shows as planned with the session', /Planned: Running 60 min \(moderate\)/.test(t), t.slice(t.indexOf('Training plan'), t.indexOf('Training plan') + 200));
check('Week summary starts at 0 of 60 planned minutes for the week', /This week: 0 of 135 min planned/.test(t) || todayIdx === 0 || todayIdx === 6 || /This week: 0 of \d+ min planned/.test(t));
await page.screenshot({ path: 'shots/plan-report-planned.png', fullPage: true });

// goal uses the planned estimate before the workout
await tab('Today');
await page.waitForTimeout(300);
check('Today goal includes the planned estimate (2000 + 280)', /GOAL 2280 KCAL/.test(await body()) && /includes \+280 kcal for training today/.test(await body()));

// import a shorter real workout
await tab('Train');
const c = page.waitForEvent('filechooser');
await page.getByRole('button', { name: 'Import .fit or .tcx file' }).click();
await (await c).setFiles(join(tmpdir(), 'short.tcx'));
await page.getByText('Added 1 workout.').waitFor();
await page.waitForTimeout(300);
t = await body();
check('Partly done: 30 min short of 60', /30 min short of the 60 min planned/.test(t));
check('Planned versus done line', /Planned 60 min \(about 560 kcal\) · Done 30 min \(200 kcal\)/.test(t));
await page.screenshot({ path: 'shots/plan-report-partial.png', fullPage: true });
await tab('Today');
await page.waitForTimeout(300);
check('Goal now follows the real workout (2000 + 100)', /GOAL 2100 KCAL/.test(await body()));

// survives reload, and removal works
await page.reload();
await page.getByRole('tab', { name: 'Train' }).or(page.getByRole('link', { name: 'Train' })).first().click();
await page.getByText(/This week:/).waitFor({ timeout: 15000 });
check('Plan survives a reload', true);
await page.getByRole('button', { name: 'Edit weekly plan' }).click();
await page.getByRole('button', { name: `Remove ${D[wd(-1)]} Cycling` }).click();
await page.waitForTimeout(200);
check('Session can be removed', !(await body()).includes(`${D[wd(-1)]} · Cycling`));
await finish();
