import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { start } from './lib.mjs';

mkdirSync('shots', { recursive: true });
const { page, check, tab, finish } = await start({ width: 390, height: 844 }, 'light');
const body = () => page.locator('body').innerText();
const D = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const wd = (offset) => (((new Date().getDay() + 6) % 7) + offset + 7) % 7;
const key = (offsetDays) => { const d = new Date(); d.setDate(d.getDate() + offsetDays); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const email = `race${Date.now()}@example.com`;
const started = new Date(Date.now() - 3600_000).toISOString();
writeFileSync(join(tmpdir(), 'hard.tcx'), `<?xml version="1.0"?><TrainingCenterDatabase><Activities><Activity Sport="Running"><Id>${started}</Id><Lap><TotalTimeSeconds>3600</TotalTimeSeconds><DistanceMeters>10000</DistanceMeters><Calories>700</Calories></Lap></Activity></Activities></TrainingCenterDatabase>`);

await page.goto('http://localhost:5173/');
await page.getByRole('button', { name: /^Add food to / }).waitFor({ timeout: 20000 });
await tab('Train');
await page.getByText('Start here').waitFor();
check('Free plan sees the start card with add buttons', true);

await tab('Settings');
await page.getByRole('radio', { name: 'Create account' }).click();
await page.getByLabel('Email').fill(email);
await page.getByLabel('Password', { exact: true }).fill('race-password-12345');
await page.getByRole('checkbox', { name: /or older/ }).click();
await page.getByRole('checkbox', { name: /read the privacy policy/ }).click();
await page.getByRole('button', { name: 'Create account' }).last().click();
await page.getByText(`Signed in as ${email}`).waitFor({ timeout: 10000 });
await fetch(`http://localhost:8790/__test/grant?email=${encodeURIComponent(email)}&plan=athlete`);
await page.getByRole('button', { name: 'Refresh my plan' }).click();
await page.getByText('Athlete plan').first().waitFor({ timeout: 10000 });

await tab('Train');
await page.getByText(/No races yet/).waitFor();
check('Empty states invite setup', /No weekly plan yet/.test(await body()) && /Add sessions to your weekly plan/.test(await body()));

// weekly plan: today 60 min moderate, tomorrow 90 min moderate
await page.getByRole('button', { name: 'Set up weekly plan' }).click();
async function add(idx, sport, min, intensity) {
  await page.getByRole('radio', { name: D[idx], exact: true }).click();
  await page.getByRole('radio', { name: sport, exact: true }).click();
  await page.getByLabel('Minutes', { exact: true }).fill(String(min));
  await page.getByRole('radio', { name: intensity, exact: true }).click();
  await page.getByRole('button', { name: 'Add to plan' }).click();
  await page.getByText(`Added ${D[idx]} ${sport}.`).waitFor();
}
await add(wd(0), 'Running', 60, 'moderate');
await add(wd(1), 'Running', 90, 'moderate');
await page.goBack();
await page.getByText('Next up').waitFor();

// race editor: bad inputs first
await page.getByRole('button', { name: 'Add a race' }).click();
await page.getByRole('button', { name: 'Save race' }).click();
await page.getByText('Give the race a name.').waitFor();
await page.getByLabel('Race name').fill('Turkey Half');
await page.getByLabel('Date (YYYY-MM-DD)').fill('2026-13-40');
await page.getByRole('button', { name: 'Save race' }).click();
await page.getByText(/Enter the date as YYYY-MM-DD/).waitFor();
await page.getByLabel('Date (YYYY-MM-DD)').fill('2020-01-01');
await page.getByRole('button', { name: 'Save race' }).click();
await page.getByText('That date has already passed.').waitFor();
check('Race editor explains bad input', true);

// a far race using the shortcut, then a near one typed by hand
await page.getByRole('radio', { name: 'In 8 weeks' }).click();
await page.getByLabel('Race name').fill('Spring Half');
await page.getByLabel('Goal finish time in minutes (optional)').fill('120');
await page.getByRole('button', { name: 'Save race' }).click();
await page.getByText('Spring Half').first().waitFor();
await page.getByRole('button', { name: 'Add a race' }).click();
await page.getByLabel('Race name').fill('Local 10K');
await page.getByLabel('Date (YYYY-MM-DD)').fill(key(10));
await page.getByLabel('Goal finish time in minutes (optional)').fill('110');
await page.getByRole('button', { name: 'Save race' }).click();
await page.getByText('Local 10K').first().waitFor();
let t = await body();
check('A new plan is not marked down for time before tracking began', !/You did 0%/.test(t) && /No workouts imported/.test(t));
check('Both races listed with countdowns', /Spring Half/.test(t) && /Local 10K/.test(t) && /in 10 days/.test(t) && /in 56 days \(8 weeks\)/.test(t));
check('Nearest race sets the phase to Taper', /Local 10K: in 10 days · Taper/.test(t));
check('Goal time shown as h:mm', /goal 1:50/.test(t) && /goal 2:00/.test(t));
check('Taper trims the planned sessions', /trimmed from 60 min for taper/.test(t) && /trimmed from 90 min for taper/.test(t));
check('Race fueling appears within two weeks', /Race fueling: Local 10K/.test(t) && /event over 90 minutes/.test(t));
check('Short session gets simple food advice and the disclaimer', /Normal meals are enough/.test(t) && /not medical advice/.test(t));

// import a hard 60 minute run from an hour ago, then recovery
await page.getByRole('button', { name: 'Import .fit or .tcx file' }).waitFor();
const c = page.waitForEvent('filechooser');
await page.getByRole('button', { name: 'Import .fit or .tcx file' }).click();
await (await c).setFiles(join(tmpdir(), 'hard.tcx'));
await page.getByText('Added 1 workout.').waitFor();
await page.waitForTimeout(400);
t = await body();
check('Recovery estimate appears after a hard session', /hours until fully recovered/.test(t) && /Estimated fully recovered around/.test(t));
check('Next session is tomorrow, with food prep for a longer run', /Tomorrow: Running 70 min, moderate/.test(t) && /2 to 3 hours before/.test(t) && /Carbohydrate is optional for sessions this length/.test(t));
check('Recovery says it is an estimate', /not a measurement and not medical advice/.test(t));
const before = Number(/About (\d+) hours until fully recovered/.exec(t)?.[1]);
await page.getByRole('radio', { name: 'Wiped out' }).click();
await page.waitForTimeout(300);
t = await body();
const after = Number(/About (\d+) hours until fully recovered/.exec(t)?.[1]);
check('Feeling wiped out lengthens recovery', after > before, `${before} -> ${after}`);
check('Tired check-in suggests a professional for pain', /check with a health professional/.test(t));
await page.setViewportSize({ width: 390, height: 2500 });
await page.waitForTimeout(500);
await page.evaluate(() => { document.querySelectorAll('*').forEach((e) => { if (e.scrollTop) e.scrollTop = 0; }); window.scrollTo(0, 0); });
await page.waitForTimeout(200);
await page.screenshot({ path: 'shots/train-tab.png' });
await page.setViewportSize({ width: 390, height: 844 });

// survives reload and removal
await page.reload();
await page.getByRole('tab', { name: 'Train' }).or(page.getByRole('link', { name: 'Train' })).first().click();
await page.getByText('Local 10K').first().waitFor({ timeout: 15000 });
check('Races and check-in survive a reload', /Local 10K/.test(await body()) && (await page.getByRole('radio', { name: 'Wiped out' }).getAttribute('aria-checked')) === 'true');
await page.getByRole('button', { name: 'Remove Local 10K' }).click();
await page.waitForTimeout(300);
check('Race can be removed and the next race takes over', !/Local 10K/.test(await body()) && /Spring Half/.test(await body()));
await finish();
