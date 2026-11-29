/**
 * V1.0 Milestone E browser checks (RELEASE-CRITERIA), on a production build served under the deployed base path:
 *  - the wizard can be completed with the keyboard only; the document is RTL Hebrew;
 *  - no serious or critical accessibility violations (axe, WCAG 2 A/AA) in the wizard, the summary and the advanced view;
 *  - print shows the snapshot header and the report and hides the controls; print is disabled while recalculating;
 *  - the actual-offer panel works with the keyboard only; it sends nothing and stores nothing; "forget" removes every app key;
 *  - the shared-device warning is shown before saving;
 *  - timings at 4× CPU slowdown against the proposed budgets (reported; fails only far beyond them).
 * Usage: node tests/e2e/release.mjs   (E2E_DIST, E2E_BASE as for privacy.mjs; E2E_PERF_OUT=<file> writes timings)
 */
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { serve } from './server.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

// The live guide is tested in tour.mjs; here it is marked seen once per tab (a later "forget" still clears it).
const seedTour = (p) =>
  p.addInitScript(() => {
    if (!sessionStorage.getItem('tour-seeded')) {
      localStorage.setItem('mimush-chacham:tour:v1', JSON.stringify({ wizard: true, results: true }));
      sessionStorage.setItem('tour-seeded', '1');
    }
  });
const { default: AxeBuilder } = require('@axe-core/playwright');

const failures = [];
const timings = {};
const srv = await serve();
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await context.newPage();
await seedTour(page);
const requests = [];
const errors = [];
page.on('request', (r) => requests.push(r.url()));
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

const axe = async (where) => {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  const bad = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  for (const v of bad) failures.push(`axe (${where}): ${v.id} — ${v.help} (${v.nodes.length}) e.g. ${v.nodes[0]?.target?.join(' ')}`);
};
/** Press Tab until the focused element matches; fails if it is not reachable. */
const tabTo = async (selector, what, max = 40) => {
  for (let i = 0; i < max; i += 1) {
    await page.keyboard.press('Tab');
    if (await page.evaluate((s) => !!document.activeElement && document.activeElement.matches(s), selector)) return true;
  }
  failures.push(`keyboard: could not reach ${what} with Tab`);
  return false;
};

await page.goto(srv.url);
await page.waitForSelector('.wizard');
// RTL Hebrew document.
const dir = await page.evaluate(() => [document.documentElement.dir, document.documentElement.lang].join('/'));
if (dir !== 'rtl/he') failures.push(`document is ${dir}, expected rtl/he`);
await axe('wizard');

// Keyboard-only wizard.
const submit = '.wizard-actions button[type=submit]';
const step = async (title) => (await page.locator('.wizard-title').textContent())?.includes(title);
await tabTo(submit, 'next (welcome)');
await page.keyboard.press('Enter');
// Land step by keyboard: "don't know" for the purchase price.
if (await tabTo('[aria-label="תשובות אחרות"] button', 'the "don\'t know" purchase price')) await page.keyboard.press('Enter');
await tabTo(submit, 'next (land)');
await page.keyboard.press('Enter');
if (await tabTo('input', 'capital input')) await page.keyboard.type('350000');
await page.keyboard.press('Enter');
if (await tabTo('input', 'repayment input')) await page.keyboard.type('6000');
await page.keyboard.press('Enter');
if (await tabTo('input[type=radio]', 'a goal')) await page.keyboard.press('Space');
await tabTo(submit, 'next (goal)');
await page.keyboard.press('Enter');
// Tax step by keyboard: the only-home answer.
if (await tabTo('input[type=radio]', 'the only-home answer')) await page.keyboard.press('Space');
await tabTo(submit, 'next (tax)');
await page.keyboard.press('Enter');
// Summary: the shared-device warning before the one checkbox (the estimate + saving) is used.
if (!(await page.locator('.shared-device-warning').isVisible())) failures.push('shared-device warning not shown at the save box');
if (await tabTo('.ack input', 'the summary checkbox')) await page.keyboard.press('Space');
await tabTo(submit, 'finish');
await page.keyboard.press('Enter');
try {
  await page.waitForSelector('.priorities', { timeout: 15_000 });
} catch {
  failures.push(`keyboard: wizard not completed (stuck at "${await page.locator('.wizard-title').textContent().catch(() => '?')}")`);
}
void step;
// The previous result is dimmed (aria-busy) while a newer one computes — a transient state; check the settled page.
await page.waitForFunction(() => !document.querySelector('.results-updating'), null, { timeout: 15_000 });
await axe('summary');

/** Money must read correctly: never "1,000 אלף" (that is a million), no "1.00 / 1.50 מיליון", no English "K". */
const badNumbers = async (where) => {
  const text = await page.evaluate(() => document.body.innerText);
  const bad = [...text.matchAll(/\d{1,3}(,\d{3})+ אלף|\d\.\d*0 מיליון|\d\.0+ מיליון|\d+K\b/g)].map((m) => m[0]);
  if (bad.length) failures.push(`numbers (${where}): ${[...new Set(bad)].slice(0, 5).join(' | ')}`);
};
await badNumbers('summary');
// Guided results: each option on its own step (the direction first, fully open, with its numbers, its money timeline
// and its risk factors), then all options together as an accordion — one open at a time. The breakdowns (where the
// rights go, give vs get) are in the advanced view only; "other ways to the same apartment" is gone.
const tourChecks = async (card, where, detailed = false) => {
  const rights = await card.locator('figure.viz[aria-label="לאן הולכות הזכויות"]').isVisible();
  if (detailed && !rights) failures.push(`${where}: no rights chart`);
  if (!detailed && rights) failures.push(`${where}: rights chart shown in the simple view`);
  if (!detailed && (await card.locator('[data-tour="give-get"]').count())) failures.push(`${where}: give/get shown in the simple view`);
  if (await card.locator('.variants').count()) failures.push(`${where}: "other ways" variants shown`);
  if (!(await card.locator('.milestones').isVisible())) failures.push(`${where}: no money timeline`);
  if (await card.locator('.milestones-compact').count()) failures.push(`${where}: a different (compact) money timeline`);
  if (!(await card.locator('.risk-meter').first().isVisible())) failures.push(`${where}: no risk meter`);
  await badNumbers(where);
};
const stepper = page.locator('.results-stepper');
// Simple view: the options one by one — no "all options" step.
const nSteps = await stepper.locator('.rs-btn').count();
if (nSteps < 2) failures.push(`results stepper has ${nSteps} steps`);
if (await stepper.getByText('כל האפשרויות').count()) failures.push('simple view: the "all options" step is shown (advanced only)');
for (let k = 0; k < nSteps; k += 1) {
  const shown = page.locator('.priorities .priority-card');
  if ((await shown.count()) !== 1) failures.push(`results step ${k + 1}: ${await shown.count()} cards shown (expected 1)`);
  await tourChecks(shown.first(), `results step ${k + 1}`);
  if (k < nSteps - 1) {
    // Keyboard: the next-step button is reachable and works.
    await page.locator('.tour-nav .btn-primary').focus();
    await page.keyboard.press('Enter');
    await page.waitForTimeout(150);
  } else if (await page.locator('.tour-nav .btn-primary').count()) failures.push('simple view: a next button after the last option');
}
await stepper.locator('.rs-btn').first().click();
// Advanced view only: "all options" — the comparison table and every option as an accordion, one open at a time.
const allOptionsChecks = async () => {
  const st = page.locator('.results-stepper');
  const n = await st.locator('.rs-btn').count();
  await st.getByText('כל האפשרויות').click();
  await page.waitForTimeout(200);
  const cmpCols = await page.locator('.cmp-table [role="columnheader"]').count();
  const cmpRows = await page.locator('.cmp-table [role="rowheader"]').count();
  if (cmpCols !== n - 1 || cmpRows < 6) failures.push(`all options: comparison table has ${cmpCols} option columns and ${cmpRows} rows`);
  const cards = page.locator('.priorities .priority-card');
  const nCards = await cards.count();
  if (nCards !== n - 1) failures.push(`all options: ${nCards} cards for ${n - 1} options`);
  const openCount = async () => page.locator('.priority-card .route-toggle[aria-expanded="true"]').count();
  if ((await openCount()) !== 1) failures.push(`all options: ${await openCount()} open at start (expected 1)`);
  for (let k = 0; k < nCards; k += 1) {
    const card = cards.nth(k);
    const toggle = card.locator('button.route-toggle');
    if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
    await tourChecks(card, `all options, card ${k + 1}`, true);
    if ((await openCount()) !== 1) failures.push(`all options: opening card ${k + 1} left ${await openCount()} open`);
  }
  await st.locator('.rs-btn').first().click();
};

// Excel export: built in the browser, downloaded, nothing sent.
{
  const beforeExport = requests.length;
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 20_000 }), page.getByRole('button', { name: 'ייצוא לאקסל' }).first().click()]);
  const file = await download.path();
  const { readFileSync } = await import('node:fs');
  const bytes = readFileSync(file);
  if (!(bytes.length > 5000 && bytes[0] === 0x50 && bytes[1] === 0x4b)) failures.push(`export: not an xlsx (${bytes.length} bytes)`);
  if (!/^mimush-chacham-\d{4}-\d{2}-\d{2}\.xlsx$/.test(download.suggestedFilename())) failures.push(`export: file name ${download.suggestedFilename()}`);
  const sent = requests.slice(beforeExport).filter((u) => !u.includes('/assets/workbook-'));
  if (sent.length) failures.push(`export triggered requests: ${sent.join(', ')}`);
}

// Advanced view, offer check: nothing sent, nothing stored.
await page.getByRole('switch', { name: /תצוגה מתקדמת/ }).check();
await page.waitForSelector('#offer-title');
await page.waitForFunction(() => !document.querySelector('.results-updating'), null, { timeout: 15_000 });
await allOptionsChecks();
await axe('advanced view');
await page.evaluate(() => document.querySelectorAll('details:not([name])').forEach((d) => (d.open = true)));
await badNumbers('advanced view');
// The detail sections are one accordion (one open at a time): open each, check its numbers, charts and overflow.
const sectionSummaries = page.locator('details[name="advanced-detail"] > summary');
const seenFigures = new Set();
const overflowing = new Set();
for (let k = 0; k < (await sectionSummaries.count()); k += 1) {
  await sectionSummaries.nth(k).click();
  await page.waitForTimeout(300);
  const open = await page.locator('details[name="advanced-detail"][open]').count();
  if (open !== 1) failures.push(`advanced: ${open} sections open after opening section ${k + 1}`);
  await badNumbers(`advanced section ${k + 1}`);
  const r = await page.evaluate(() => {
    const vis = [...document.querySelectorAll('figure.viz')].filter((f) => f.getBoundingClientRect().width > 0);
    return { names: vis.map((f) => f.getAttribute('aria-label')), over: vis.filter((f) => f.scrollWidth - f.clientWidth > 1).map((f) => f.getAttribute('aria-label')) };
  });
  r.names.forEach((n, i) => seenFigures.add(`${n}#${i}`));
  r.over.forEach((n) => overflowing.add(n));
}
const figures = await page.locator('figure.viz').count();
if (figures < 15) failures.push(`advanced view has only ${figures} charts`);
if (overflowing.size) failures.push(`charts overflow: ${[...overflowing].join(', ')}`);
const before = requests.length;
const offer = page.locator('section[aria-labelledby="offer-title"]');
// Keyboard: from the panel's heading, Tab to the fields, type a decimal %, and choose the VAT payer.
const tabToLabel = async (text, what, max = 40) => {
  for (let i = 0; i < max; i += 1) {
    await page.keyboard.press('Tab');
    const hit = await page.evaluate((t) => {
      const a = document.activeElement;
      return !!a && !!a.closest('section[aria-labelledby="offer-title"]') && (a.closest('label')?.textContent ?? a.getAttribute('aria-label') ?? '').includes(t);
    }, text);
    if (hit) return true;
  }
  failures.push(`keyboard: could not reach ${what} in the offer panel with Tab`);
  return false;
};
await page.evaluate(() => {
  const h = document.getElementById('offer-title');
  h.setAttribute('tabindex', '-1');
  h.focus();
});
if (await tabToLabel('אחוז קומבינציה', 'the combination %')) await page.keyboard.type('41.5');
// The select is reached with Tab; the option is picked on the focused element (headless Chromium on macOS cannot drive
// a native select list with synthetic arrow keys or Hebrew type-ahead).
if (await tabToLabel('מע״מ על שירותי הבנייה', 'the VAT payer')) await page.locator(':focus').selectOption('owner');
const typed = await offer.getByLabel('אחוז קומבינציה (%)').inputValue();
if (typed !== '41.5') failures.push(`keyboard: typing 41.5 in the offer's combination % shows "${typed}"`);
await offer.getByRole('columnheader', { name: 'לפי ההצעה' }).waitFor({ timeout: 15_000 }).catch(() => failures.push('keyboard: the offer comparison did not appear after typing'));
const vatChosen = await offer.getByLabel('מע״מ על שירותי הבנייה — משלם').inputValue();
if (vatChosen !== 'owner') failures.push(`keyboard: VAT payer select not set (value "${vatChosen}")`);
if (await offer.getByText('מי משלם את המע״מ על שירותי הבנייה שאתם מקבלים?').count()) failures.push('offer: the VAT question is still listed after the payer was entered');
await page.waitForTimeout(300);
if (requests.length > before) failures.push(`offer check triggered requests: ${requests.slice(before).join(', ')}`);
const stored = await page.evaluate(() => Object.keys(localStorage).map((k) => `${k}=${localStorage.getItem(k)}`).join('\n'));
if (/0\.415|41\.5/.test(stored)) failures.push('offer terms found in localStorage');

// Print: the snapshot header and the report; controls hidden.
await page.emulateMedia({ media: 'print' });
const header = page.locator('.print-header');
if (!(await header.isVisible())) failures.push('print: header not visible');
else if (!/חישוב [0-9a-f]{8}/.test((await header.textContent()) ?? '')) failures.push('print: snapshot id missing in the header');
if (!(await page.locator('.print-report').isVisible())) failures.push('print: report not visible');
if (await page.locator('.answers-bar').isVisible()) failures.push('print: answers bar (controls) printed');
if (await page.locator('.offer-grid').isVisible()) failures.push('print: offer form printed');
await badNumbers('print');
await page.emulateMedia({ media: 'screen' });

// Stale then print: right after an input change the print button is disabled; it comes back when the result is current.
const printBtn = page.getByRole('button', { name: 'הדפסת סיכום לפגישה' }).first();
await page.getByLabel('רווח יזמי בשירותי בנייה').fill('0.15');
if (!(await printBtn.isDisabled())) failures.push('print enabled while a newer calculation is pending');
await page.waitForFunction(() => !document.querySelector('.results-updating'), null, { timeout: 15_000 });
if (await printBtn.isDisabled()) failures.push('print still disabled after the calculation finished');

// Performance at 4× CPU slowdown.
const cdp = await page.context().newCDPSession(page);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
const slider = page.getByLabel('רווח יזמי בשירותי בנייה');
timings.inputPaintMs = await slider.evaluate(
  (el) =>
    new Promise((resolve) => {
      const t = performance.now();
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      set.call(el, '0.18');
      el.dispatchEvent(new Event('input', { bubbles: true }));
      requestAnimationFrame(() => requestAnimationFrame(() => resolve(Math.round(performance.now() - t))));
    }),
);
const t0 = Date.now();
await page.waitForFunction(() => !!document.querySelector('.results-updating'), null, { timeout: 5000 }).catch(() => {});
await page.waitForFunction(() => !document.querySelector('.results-updating'), null, { timeout: 30_000 });
timings.recalculationMs = Date.now() - t0; // includes the 250 ms debounce
const joint = page.locator('section[aria-labelledby="joint-title"]');
const t1 = Date.now();
await joint.getByRole('button', { name: 'חיפוש תנאים' }).click();
await joint.getByText(/נבדקו \d+ חוזים/).waitFor({ timeout: 120_000 });
timings.jointSearchMs = Date.now() - t1;
const t2 = Date.now();
await offer.getByLabel('אחוז קומבינציה (%)').fill('42');
await page.waitForTimeout(50);
await offer.getByRole('columnheader', { name: 'לפי ההצעה' }).waitFor({ timeout: 30_000 });
timings.offerCheckMs = Date.now() - t2;
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
const BUDGET = { inputPaintMs: 100, recalculationMs: 1250, jointSearchMs: 3000, offerCheckMs: 1000 };
for (const [k, b] of Object.entries(BUDGET)) if (timings[k] > 3 * b) failures.push(`performance: ${k} ${timings[k]} ms is more than 3× the budget (${b} ms)`);

// Reset: forget removes every app key.
await page.getByRole('button', { name: 'מחיקת התשובות השמורות' }).click();
const left = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('mimush-chacham:')));
if (left.length) failures.push(`forget left keys: ${left.join(', ')}`);

const foreign = requests.filter((u) => !u.startsWith(srv.origin) && !u.startsWith('data:'));
if (foreign.length) failures.push(`cross-origin requests: ${foreign.join(', ')}`);
if (errors.length) failures.push(`console errors: ${errors.join(' | ')}`);

await browser.close();
srv.close();
console.log(`timings at 4× CPU slowdown: ${JSON.stringify(timings)}`);
if (process.env.E2E_PERF_OUT) writeFileSync(process.env.E2E_PERF_OUT, JSON.stringify(timings, null, 2) + '\n');
if (failures.length) {
  console.error('FAIL\n' + failures.join('\n'));
  process.exit(1);
}
console.log('release/e2e: OK — keyboard, RTL, accessibility, charts, print, stale print, offer privacy, reset, performance');
