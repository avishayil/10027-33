/**
 * Browser check against the production build (run `npm run build` first).
 *  - Changing personal financial inputs triggers no network requests.
 *  - The advanced features (joint search, group planner, contingent and concession cards) send nothing and store
 *    nothing: group inputs never reach localStorage.
 *  - A result computed on older inputs is hidden once the inputs change (no stale result under current labels).
 *  - No request ever leaves the page's own origin.
 *  - No CSP violations or console errors; no horizontal scroll at phone width.
 * E2E_BASE (e.g. /10027-33/) serves and tests the build under the same base path it is deployed at.
 * Usage: node tests/e2e/privacy.mjs [screenshotDir]
 */
import { createRequire } from 'node:module';
import { serve } from './server.mjs';

// Resolved with require() so a globally installed Playwright (NODE_PATH) also works.
const { chromium } = createRequire(import.meta.url)('playwright');

// The live guide is tested in tour.mjs; here it is marked seen once per tab (a later "forget" still clears it).
const seedTour = (p) =>
  p.addInitScript(() => {
    if (!sessionStorage.getItem('tour-seeded')) {
      localStorage.setItem('mimush-chacham:tour:v1', JSON.stringify({ wizard: true, results: true }));
      sessionStorage.setItem('tour-seeded', '1');
    }
  });
const shotDir = process.argv[2];
// E2E_DIST / E2E_BASE: the build and the base path it is served from (CI tests the deployed build and path).
const srv = await serve();
const origin = srv.origin;
const BASE = new URL(srv.url).pathname;

const failures = [];
const browser = await chromium.launch();
for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 900 }]) {
  const page = await browser.newPage({ viewport });
  await seedTour(page);
  const requests = [];
  const errors = [];
  page.on('request', (r) => requests.push(r.url()));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(origin + BASE);
  const shot = async (name) => shotDir && page.screenshot({ path: `${shotDir}/${name}-${viewport.width}.png`, fullPage: true });

  // First visit: the onboarding wizard.
  await page.waitForSelector('.wizard');
  const initial = requests.length;
  await shot('w0-welcome');
  const next = () => page.locator('.wizard-actions button[type=submit]').click();
  await next();
  // Keyboard / screen reader: focus moves to the step heading, and every visible control has an accessible name.
  const focused = await page.evaluate(() => document.activeElement?.classList.contains('wizard-title'));
  if (!focused) failures.push(`${viewport.width}px: focus did not move to the wizard step heading`);
  await shot('w1-land');
  // The land step also asks what the land cost: blocked until a price or "don't know" is given.
  await next();
  if (!(await page.locator('.wizard .field-error').isVisible())) failures.push(`${viewport.width}px: missing purchase price was not blocked`);
  await page.getByLabel('כמה שילמתם על הקרקע כשנרכשה (₪, סה״כ)?').fill('150000');
  await page.getByLabel('באיזו שנה נרכשה?').fill('2005');
  if (!(await page.getByText('מחיר הרכישה במחירי היום (צמוד למדד)').isVisible())) failures.push(`${viewport.width}px: indexed purchase price not shown`);
  await shot('w1b-land-purchase');
  await next();
  // Capital is required — an empty answer is blocked with a message.
  await next();
  if (!(await page.locator('.wizard .field-error').isVisible())) failures.push(`${viewport.width}px: empty capital was not blocked`);
  await page.getByLabel('כמה הון עצמי תוכלו להשקיע?').fill('350000');
  await shot('w2-capital');
  await next();
  await page.getByLabel('כמה תוכלו להחזיר בחודש על משכנתא חדשה?').fill('6000');
  await shot('w3-repayment');
  await next();
  await page.getByText('לסיים עם דירה שלמה').click();
  await shot('w4-goal');
  await next();
  // The tax step is required: skipping it is blocked; "don't know" is an answer.
  await next();
  if (!(await page.locator('.wizard .field-error').isVisible())) failures.push(`${viewport.width}px: unanswered tax step was not blocked`);
  await page.getByText('כן, דירה יחידה').click();
  await shot('w4b-tax');
  await next();
  // No terms step: the summary follows, with one required checkbox (the estimate + saving in this browser).
  if (await page.getByLabel('אחוז קומבינציה').count()) failures.push(`${viewport.width}px: terms sliders shown in the wizard`);
  await next();
  if (!(await page.locator('.wizard .field-error').isVisible())) failures.push(`${viewport.width}px: unticked summary checkbox was not blocked`);
  await page.getByLabel(/לשמור את התשובות/).check();
  await shot('w6-summary');
  await next();
  // Simple view: only the three priorities; the details appear behind the advanced toggle.
  await page.waitForSelector('.priorities');
  if ((await page.locator('.priority-card').count()) === 0) failures.push(`${viewport.width}px: no priorities shown`);
  if (await page.locator('.verdict, .verdict-empty').count()) failures.push(`${viewport.width}px: details visible in simple view`);
  await shot('main');
  await page.getByRole('switch', { name: /תצוגה מתקדמת/ }).check();
  await page.waitForSelector('.verdict, .verdict-empty');
  await shot('main-advanced');

  const unnamed = await page.evaluate(() =>
    [...document.querySelectorAll('input, select, button')]
      .filter((el) => el.offsetParent !== null)
      .filter((el) => {
        const id = el.getAttribute('id');
        const byFor = id ? document.querySelector(`label[for="${CSS.escape(id)}"]`) : null;
        return !(el.getAttribute('aria-label') || el.closest('label') || byFor || (el.tagName === 'BUTTON' && el.textContent.trim()));
      })
      .map((el) => el.outerHTML.slice(0, 80)),
  );
  if (unnamed.length) failures.push(`${viewport.width}px: controls without an accessible name: ${unnamed.join(' | ')}`);

  // Advanced features: the joint search and the group planner run locally.
  if (!(await page.locator('#concessions-title').count())) failures.push(`${viewport.width}px: concessions card missing`);
  const joint = page.locator('section[aria-labelledby="joint-title"]');
  await joint.getByRole('button', { name: 'חיפוש תנאים' }).click();
  await joint.getByText(/נבדקו \d+ חוזים/).waitFor({ timeout: 60_000 });
  const group = page.locator('section[aria-labelledby="group-title"]');
  await group.getByRole('button', { name: 'תכנון קבוצתי' }).click();
  await group.getByText('חוזה אחד לכולם', { exact: false }).waitFor({ timeout: 60_000 });
  await shot('advanced-features');

  // Main screen interactions.
  await page.getByLabel('רווח יזמי בשירותי בנייה').fill('0.2');
  await page.waitForTimeout(200);
  const afterInputs = requests.slice(initial);
  if (afterInputs.length) failures.push(`${viewport.width}px: inputs triggered requests: ${afterInputs.join(', ')}`);
  // UX1: the joint result was computed on the old markup — it must be hidden now, not shown under the new labels.
  if (!(await joint.getByText('הנתונים השתנו').isVisible())) failures.push(`${viewport.width}px: stale joint-search result still shown after an input change`);
  if (await joint.getByText(/נבדקו \d+ חוזים/).count()) failures.push(`${viewport.width}px: stale joint-search details still rendered`);
  // Group inputs are never stored.
  const stored = await page.evaluate(() => Object.keys(localStorage).map((k) => localStorage.getItem(k)).join('\n'));
  if (/בעלים \d|2000000|2,000,000/.test(stored)) failures.push(`${viewport.width}px: group inputs found in localStorage`);

  // Answers persist after a reload (consent was on by default) …
  await page.reload();
  await page.waitForSelector('.answers-bar');
  if (!(await page.locator('.answers-bar').getByText('350,000').isVisible())) failures.push(`${viewport.width}px: saved answers not restored`);
  // … and can be forgotten.
  await page.getByRole('button', { name: 'מחיקת התשובות השמורות' }).click();
  await page.reload();
  await page.waitForSelector('.wizard');
  await page.evaluate(() => localStorage.clear());

  const foreign = requests.filter((u) => !u.startsWith(origin) && !u.startsWith('data:'));
  if (foreign.length) failures.push(`${viewport.width}px: cross-origin requests: ${foreign.join(', ')}`);
  if (errors.length) failures.push(`${viewport.width}px: console errors: ${errors.join(' | ')}`);

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (overflow > 1) failures.push(`${viewport.width}px: horizontal overflow of ${overflow}px`);

  await page.close();
}
await browser.close();
srv.close();

if (failures.length) {
  console.error('FAIL\n' + failures.join('\n'));
  process.exit(1);
}
console.log('privacy/e2e: OK — no network requests from inputs, no cross-origin requests, no console errors, no overflow');
