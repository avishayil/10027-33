/**
 * The live guide (rc.11), at 360 / 390 / 1280 px:
 *  - first visit: the wizard tour opens on the land question; the card is on screen and does not cover what it points
 *    at; ← / → move, Tab stays inside, Esc closes; axe has no serious violations while it is open;
 *  - it does not come back after a reload; the header button replays it;
 *  - the results tour opens once, the first time results appear, and can be finished step by step;
 *  - "מחיקת התשובות השמורות" brings the guide back on the next visit;
 *  - no request leaves the page's own origin.
 */
import { createRequire } from 'node:module';
import { serve } from './server.mjs';

const req = createRequire(import.meta.url);
const { chromium } = req('playwright');
const AxeBuilder = req('@axe-core/playwright').default;
const srv = await serve();
const origin = srv.origin;
const failures = [];
const browser = await chromium.launch();

const cardBox = (page) =>
  page.evaluate(() => {
    const c = document.querySelector('.tour-card');
    const s = document.querySelector('.tour-spot');
    if (!c) return null;
    const a = c.getBoundingClientRect();
    const b = s ? s.getBoundingClientRect() : null;
    const W = document.documentElement.clientWidth;
    const H = window.innerHeight;
    const overlap = b ? Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)) : 0;
    return { inside: a.left >= -1 && a.right <= W + 1 && a.top >= -1 && a.bottom <= H + 1, overlapShare: b ? overlap / Math.max(1, b.width * b.height) : 0, count: c.querySelector('.tour-count')?.textContent ?? '' };
  });

const checkCard = async (page, where) => {
  const b = await cardBox(page);
  if (!b) return failures.push(`${where}: no guide card`);
  if (!b.inside) failures.push(`${where}: guide card off-screen`);
  if (b.overlapShare > 0.35) failures.push(`${where}: guide card covers ${Math.round(b.overlapShare * 100)}% of what it points at`);
  return b;
};

for (const width of [360, 390, 1280]) {
  const at = (s) => `${width}px ${s}`;
  const context = await browser.newContext({ viewport: { width, height: 860 } });
  const page = await context.newPage();
  const requests = [];
  page.on('request', (r) => requests.push(r.url()));
  await page.goto(srv.url);
  await page.waitForSelector('.wizard');
  await page.getByRole('button', { name: 'בואו נתחיל' }).click();
  // Wizard tour.
  try {
    await page.waitForSelector('.tour-card[role="dialog"]', { timeout: 4000 });
  } catch {
    failures.push(at('the wizard tour did not open on the first visit'));
  }
  if (await page.locator('.tour-card').count()) {
    const b1 = await checkCard(page, at('wizard step 1'));
    const total = Number((b1?.count ?? '').split('מתוך')[1]);
    if (!(total >= 4)) failures.push(at(`wizard tour has ${total} steps`));
    const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    for (const v of axe.violations.filter((x) => x.impact === 'serious' || x.impact === 'critical')) failures.push(at(`axe with the guide open: ${v.id} (${v.nodes[0]?.target?.join(' ')})`));
    await page.keyboard.press('ArrowLeft');
    await page.waitForTimeout(450);
    if (!(await page.locator('.tour-count').textContent())?.startsWith('2')) failures.push(at('← did not move to step 2'));
    await checkCard(page, at('wizard step 2'));
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(300);
    if (!(await page.locator('.tour-count').textContent())?.startsWith('1')) failures.push(at('→ did not move back to step 1'));
    for (let k = 0; k < 4; k += 1) await page.keyboard.press('Tab');
    if (!(await page.evaluate(() => !!document.activeElement?.closest('.tour-card')))) failures.push(at('Tab left the guide card'));
    // Walk to the end by "next".
    for (let k = 0; k < total; k += 1) {
      await page.locator('.tour-card .btn-primary').click();
      await page.waitForTimeout(350);
      if (k < total - 1) await checkCard(page, at(`wizard step ${k + 2}`));
    }
    if (await page.locator('.tour-card').count()) failures.push(at('the wizard tour did not close after its last step'));
  }
  // Not again after a reload; the header button replays it; Esc closes.
  await page.reload();
  await page.waitForSelector('.wizard');
  await page.getByRole('button', { name: 'בואו נתחיל' }).click();
  await page.waitForTimeout(1200);
  if (await page.locator('.tour-card').count()) failures.push(at('the wizard tour came back after it was seen'));
  await page.getByRole('button', { name: /איך משתמשים/ }).click();
  await page.waitForSelector('.tour-card', { timeout: 3000 }).catch(() => failures.push(at('the replay button did not open the guide')));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  if (await page.locator('.tour-card').count()) failures.push(at('Esc did not close the guide'));
  // Through the wizard to results (saving the answers, to test "forget").
  await page.locator('.wizard input').first().fill('167');
  const next = () => page.locator('.wizard-actions button[type=submit]').click();
  await next();
  await page.locator('.wizard input').first().fill('350000');
  await next();
  await page.locator('.wizard input').first().fill('6000');
  await next();
  await page.locator('.wizard input[type=radio]').first().check();
  await next();
  await page.getByText('כן, דירה יחידה').click();
  await page.getByRole('button', { name: 'לא יודעים / ירושה' }).click();
  await next();
  await page.locator('.wizard .ack input').first().check();
  await next();
  await page.getByLabel(/לשמור את התשובות/).check();
  await next();
  await page.waitForSelector('.priorities', { timeout: 30_000 });
  try {
    await page.waitForSelector('.tour-card', { timeout: 5000 });
  } catch {
    failures.push(at('the results tour did not open the first time'));
  }
  if (await page.locator('.tour-card').count()) {
    const total = Number(((await page.locator('.tour-count').textContent()) ?? '').split('מתוך')[1]);
    if (!(total >= 5)) failures.push(at(`results tour has ${total} steps`));
    for (let k = 0; k < total; k += 1) {
      await checkCard(page, at(`results step ${k + 1}`));
      await page.locator('.tour-card .btn-primary').click();
      await page.waitForTimeout(450);
    }
    if (await page.locator('.tour-card').count()) failures.push(at('the results tour did not close after its last step'));
  }
  // "Forget" brings the guide back next time.
  await page.getByRole('button', { name: 'מחיקת התשובות השמורות' }).click();
  const left = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('mimush-chacham:')));
  if (left.length) failures.push(at(`"forget" left: ${left.join(', ')}`));
  await page.reload();
  await page.waitForSelector('.wizard');
  await page.getByRole('button', { name: 'בואו נתחיל' }).click();
  await page.waitForSelector('.tour-card', { timeout: 4000 }).catch(() => failures.push(at('the guide did not come back after "forget"')));
  const foreign = requests.filter((u) => !u.startsWith(origin) && !u.startsWith('data:') && !u.startsWith('blob:'));
  if (foreign.length) failures.push(at(`requests left the origin: ${foreign.join(', ')}`));
  await context.close();
}
await browser.close();
srv.close();
if (failures.length) {
  console.error(`tour/e2e: ${failures.length} problems`);
  for (const f of failures) console.error('  ', f);
  process.exit(1);
}
console.log('tour/e2e: OK — shown once, replay, keyboard, on screen without covering its target, results tour, forget brings it back');
