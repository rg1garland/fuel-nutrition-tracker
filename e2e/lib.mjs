import { existsSync, readdirSync } from 'node:fs';
import { chromium } from 'playwright-core';

/** CHROMIUM_PATH if set, else a Chromium found under PLAYWRIGHT_BROWSERS_PATH or /opt/pw-browsers, else Playwright's own. */
function chromiumPath() {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  const root = process.env.PLAYWRIGHT_BROWSERS_PATH || '/opt/pw-browsers';
  if (!existsSync(root)) return undefined;
  for (const dir of readdirSync(root).filter((d) => /^chromium-\d+$/.test(d))) {
    for (const sub of ['chrome-linux64', 'chrome-linux']) {
      const p = `${root}/${dir}/${sub}/chrome`;
      if (existsSync(p)) return p;
    }
  }
  return undefined;
}

export async function start(viewport = { width: 390, height: 844 }, colorScheme = 'light') {
  const browser = await chromium.launch({ executablePath: chromiumPath(), args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport, colorScheme });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const results = [];
  const check = (name, ok, detail = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' -> ' + detail : ''}`); };
  const tab = (name) => page.getByRole('tab', { name }).or(page.getByRole('link', { name })).first().click();
  const finish = async () => {
    check('No browser errors', errors.length === 0, errors.join(' | '));
    await browser.close();
    console.log(`${results.filter(Boolean).length}/${results.length} passed`);
    process.exit(results.every(Boolean) ? 0 : 1);
  };
  return { page, check, tab, finish };
}
