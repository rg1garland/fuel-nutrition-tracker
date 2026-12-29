import { start } from './lib.mjs';

const { page, check, tab, finish } = await start();
const body = () => page.locator('body').innerText();
const email = `tester${Date.now()}@example.com`;
const pw1 = 'first-password-123';
const pw2 = 'second-password-456';

await page.goto('http://localhost:5173/');
await page.getByRole('button', { name: /^Add food to / }).waitFor({ timeout: 20000 });

// log something locally before having an account
await tab('Add food');
await page.getByLabel('Search foods').fill('banana');
await page.getByRole('button', { name: 'Search', exact: true }).click();
await page.getByRole('button', { name: /Open Bananas, Raw/ }).click();
await page.getByLabel('Grams').fill('100');
await page.getByRole('button', { name: /^Add to (Breakfast|Lunch|Dinner|Snacks)$/ }).click();
await page.getByText('Vitamins and minerals').waitFor();

// sign-up needs both acknowledgements
await tab('Settings');
await page.getByRole('radio', { name: 'Create account' }).click();
await page.getByLabel('Email').fill(email);
await page.getByLabel('Password', { exact: true }).fill(pw1);
const createBtn = page.getByRole('button', { name: 'Create account' }).last();
check('Create is disabled until age and policy are ticked', await createBtn.isDisabled());
await page.getByRole('checkbox', { name: /or older/ }).click();
await page.getByRole('checkbox', { name: /read the privacy policy/ }).click();
await createBtn.click();
await page.getByText(`Signed in as ${email}`).waitFor({ timeout: 10000 });
check('Signed in after sign-up on Free plan', /Free plan/.test(await body()));
await page.getByText(/Synced /).waitFor({ timeout: 10000 });
check('First sync completes', true);

// consent
await page.getByRole('checkbox', { name: 'Sync health data from my devices' }).click();
await page.waitForTimeout(500);
check('Consent toggle sticks', await page.getByRole('checkbox', { name: 'Sync health data from my devices' }).isChecked());
check('AI report toggle is locked on Free', await page.getByRole('checkbox', { name: 'AI-written daily report' }).isDisabled());

// a second device (fresh context) signs in and receives the banana
const second = await start();
await second.page.goto('http://localhost:5173/');
await second.page.getByRole('button', { name: /^Add food to / }).waitFor({ timeout: 20000 });
await second.tab('Settings');
await second.page.getByLabel('Email').fill(email);
await second.page.getByLabel('Password', { exact: true }).fill(pw1);
await second.page.getByRole('button', { name: 'Sign in', exact: true }).last().click();
await second.page.getByText(`Signed in as ${email}`).waitFor({ timeout: 10000 });
await second.page.getByText(/Synced /).waitFor({ timeout: 10000 });
await second.tab('Today');
await second.page.getByText(/Bananas, Raw/).waitFor({ timeout: 10000 });
check('Second device receives the logged food', true);

// forgot password via recorded email
await page.getByRole('button', { name: 'Sign out' }).click();
await page.getByText('Optional. An account keeps your data').waitFor();
check('Signed out', true);
await page.getByRole('radio', { name: 'Sign in' }).click();
await page.getByRole('button', { name: 'Forgot password?' }).click();
await page.getByLabel('Email').fill(email);
await page.getByRole('button', { name: 'Send reset link' }).click();
await page.getByText(/reset link is on its way/).waitFor();
await page.waitForTimeout(300);
const mail = await (await fetch('http://localhost:8790/__test/last-mail')).json();
const link = /http:\/\/localhost:5173\/reset\?token=\S+/.exec(mail?.text ?? '')?.[0];
check('Reset email contains a link', !!link);
await page.goto(link);
await page.getByLabel('New password').fill(pw2);
await page.getByRole('button', { name: 'Change password' }).click();
await page.getByText(/password was changed/).waitFor();
await page.waitForTimeout(600);
check('Token is removed from the address bar', !page.url().includes('token='), page.url());
await page.getByRole('button', { name: 'Go to Settings' }).click();
await page.getByRole('radio', { name: 'Sign in' }).click();
await page.getByLabel('Email').fill(email);
await page.getByLabel('Password', { exact: true }).fill(pw1);
await page.getByRole('button', { name: 'Sign in', exact: true }).last().click();
await page.getByText(/Email or password is not right/).first().waitFor({ timeout: 5000 });
check('Old password is rejected', true);
await page.getByLabel('Password', { exact: true }).fill(pw2);
await page.getByRole('button', { name: 'Sign in', exact: true }).last().click();
await page.getByText(`Signed in as ${email}`).waitFor({ timeout: 10000 });
check('New password works', true);

// clearing the device signs out but leaves the account copy, so signing in brings the log back
await page.getByText(/Synced /).waitFor({ timeout: 10000 });
await page.getByRole('button', { name: 'Clear this device' }).click();
await page.getByRole('button', { name: 'Yes, clear this device' }).click();
await page.getByText('Optional. An account keeps your data').waitFor({ timeout: 10000 });
await tab('Today');
check('Clearing the device empties it', !/Bananas, Raw/.test(await body()));
await page.waitForTimeout(3500); // longer than the automatic sync delay
await tab('Settings');
await page.getByLabel('Email').fill(email);
await page.getByLabel('Password', { exact: true }).fill(pw2);
await page.getByRole('button', { name: 'Sign in', exact: true }).last().click();
await page.getByText(/Synced /).waitFor({ timeout: 10000 });
await tab('Today');
await page.getByText(/Bananas, Raw/).first().waitFor({ timeout: 10000 });
check('Signing in again restores the log', true);
await tab('Settings');

// export and delete
const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export my data' }).click()]);
check('Export downloads a file', dl.suggestedFilename() === 'fuel-export.json');
await page.getByRole('button', { name: 'Delete my account' }).click();
await page.getByLabel('Confirm with your password').fill(pw2);
await page.getByRole('button', { name: 'Permanently delete my account' }).click();
await page.getByText('Optional. An account keeps your data').waitFor({ timeout: 10000 });
check('Account deleted and signed out', true);

// privacy page
await page.getByRole('radio', { name: 'Create account' }).click();
await page.getByRole('button', { name: 'Read the privacy policy' }).click();
await page.getByText(/Version 2026/).waitFor();
check('Privacy page shows draft notice', /not yet reviewed by a lawyer/.test(await body()));

await second.page.context().browser().close();
await finish();
