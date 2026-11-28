/**
 * Layout gate (visual plan rc.4): mobile-first and right-to-left, nothing overlapping. At 360, 390, 768 and 1280 px,
 * on every wizard step, the results and the advanced view (details open, animations settled):
 *  - no two text boxes overlap; no text outside the viewport; no page-level horizontal scroll;
 *  - no clipped text (a text element wider than its box without a scroll container);
 *  - every info hint and chart tooltip, when opened, stays inside the viewport;
 *  - controls are at least 44 px (inline links in running text are exempt, as WCAG 2.5.8 allows);
 *  - secondary text is at least 14 px (SVG chart labels at least 12 px); no Hebrew inside dir=ltr.
 * E2E_DIST / E2E_BASE as in privacy.mjs.
 */
import { createRequire } from 'node:module';
import { serve } from './server.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');

// The live guide is tested in tour.mjs; here it is marked seen once per tab (a later "forget" still clears it).
const seedTour = (p) =>
  p.addInitScript(() => {
    if (!sessionStorage.getItem('tour-seeded')) {
      localStorage.setItem('mimush-chacham:tour:v1', JSON.stringify({ wizard: true, results: true }));
      sessionStorage.setItem('tour-seeded', '1');
    }
  });
const srv = await serve();
const failures = [];
const browser = await chromium.launch();

const audit = async (page, where) => {
  const found = await page.evaluate(() => {
    const out = [];
    const shown = (el) => {
      // Content of a closed <details> (other than its summary) is not shown.
      const d = el.closest('details');
      if (d && !d.open && !el.closest('summary')) return false;
      for (let p = el; p && p !== document.body; p = p.parentElement) {
        const s = getComputedStyle(p);
        const b = p.getBoundingClientRect();
        if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity === 0 || b.width <= 1 || b.height <= 1) return false;
      }
      return true;
    };
    const skip = (el) => el.closest('.recharts-tooltip-wrapper, .print-only, .print-header, .print-report, .infotip-pop, [hidden]');
    const boxes = [];
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) {
      const n = w.currentNode;
      if (!n.textContent.trim()) continue;
      const el = n.parentElement;
      if (!el || skip(el) || !shown(el)) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      for (const rc of range.getClientRects()) if (rc.width > 2 && rc.height > 2) boxes.push({ t: n.textContent.trim().slice(0, 36), x1: rc.left, x2: rc.right, y1: rc.top + scrollY, y2: rc.bottom + scrollY, el });
    }
    for (let i = 0; i < boxes.length; i += 1)
      for (let j = i + 1; j < boxes.length; j += 1) {
        const a = boxes[i];
        const c = boxes[j];
        if (a.el === c.el || a.el.contains(c.el) || c.el.contains(a.el)) continue;
        const ox = Math.min(a.x2, c.x2) - Math.max(a.x1, c.x1);
        const oy = Math.min(a.y2, c.y2) - Math.max(a.y1, c.y1);
        if (ox > 3 && oy > 3) out.push(`overlap: "${a.t}" × "${c.t}"`);
      }
    const W = document.documentElement.clientWidth;
    const inScroller = (el) => {
      for (let p = el; p && p !== document.body; p = p.parentElement) if (['auto', 'scroll'].includes(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth + 1) return true;
      return false;
    };
    for (const b of boxes) if ((b.x2 > W + 1 || b.x1 < -1) && !inScroller(b.el)) out.push(`off-screen: "${b.t}"`);
    if (document.documentElement.scrollWidth > W + 1) out.push(`page scrolls sideways (${document.documentElement.scrollWidth} > ${W})`);
    for (const el of document.querySelectorAll('body *')) {
      if (el.children.length || el.closest('svg') || skip(el) || !el.textContent.trim() || !shown(el)) continue;
      const s = getComputedStyle(el);
      if (s.overflowX === 'visible' && el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0 && s.display !== 'inline') {
        const where = el.closest('[aria-label], section[aria-labelledby], .card')?.getAttribute('aria-label') ?? el.closest('section[aria-labelledby]')?.getAttribute('aria-labelledby') ?? el.parentElement?.className;
        out.push(`clipped: <${el.tagName.toLowerCase()} .${el.className}> "${el.textContent.trim().slice(0, 30)}" in ${where}`);
      }
      const fs = parseFloat(s.fontSize);
      if (fs < 13.5 && !el.closest('.build-version')) out.push(`small text ${fs}px: <${el.tagName.toLowerCase()} .${el.className}>`);
    }
    for (const t of document.querySelectorAll('svg text')) if (shown(t) && parseFloat(getComputedStyle(t).fontSize) < 12) out.push(`small chart text: "${t.textContent.slice(0, 20)}"`);
    for (const el of document.querySelectorAll('button, select, summary, [role=switch], input:not([type=checkbox]):not([type=radio]):not([type=range])')) {
      if (!shown(el) || skip(el)) continue;
      // A switch or field inside its label: the label is the target.
      const b = (el.matches('input') && el.closest('label') ? el.closest('label') : el).getBoundingClientRect();
      if (b.height < 43.5 || b.width < 24) out.push(`small target ${Math.round(b.width)}×${Math.round(b.height)}: <${el.tagName.toLowerCase()} .${el.className}> "${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 24)}"`);
    }
    for (const el of document.querySelectorAll('[dir=ltr]')) if (/[֐-׿]/.test(el.textContent)) out.push(`Hebrew in dir=ltr: "${el.textContent.trim().slice(0, 30)}"`);
    return [...new Set(out)];
  });
  for (const f of found) failures.push(`${where}: ${f}`);
};

const popups = async (page, where) => {
  // Info hints: open each, check it is on screen, close it.
  const tips = page.locator('.infotip-btn');
  for (let i = 0; i < (await tips.count()); i += 1) {
    const b = tips.nth(i);
    if (!(await b.isVisible())) continue;
    await b.scrollIntoViewIfNeeded();
    await b.click();
    const r = await page.locator('.infotip-pop').first().boundingBox();
    const W = await page.evaluate(() => document.documentElement.clientWidth);
    if (!r || r.x < 0 || r.x + r.width > W + 1) failures.push(`${where}: info hint ${i} off-screen`);
    await page.keyboard.press('Escape');
  }
  // Chart tooltips: hover the first mark of each chart.
  const figs = page.locator('figure.viz');
  for (let i = 0; i < (await figs.count()); i += 1) {
    const f = figs.nth(i);
    const mark = f.locator('.recharts-rectangle, .recharts-bar-rectangle').first();
    if (!(await mark.count()) || !(await mark.isVisible())) continue;
    await mark.scrollIntoViewIfNeeded();
    await mark.hover({ force: true }).catch(() => {});
    await page.waitForTimeout(120);
    const r = await f.evaluate((el) => {
      const t = el.querySelector('.recharts-tooltip-wrapper');
      if (!t || getComputedStyle(t).visibility === 'hidden' || !t.textContent.trim()) return null;
      const b = t.getBoundingClientRect();
      return { l: b.left, r: b.right, w: document.documentElement.clientWidth, name: el.getAttribute('aria-label') };
    });
    if (r && (r.l < -1 || r.r > r.w + 1)) failures.push(`${where}: chart tooltip off-screen in "${r.name}"`);
  }
  await page.mouse.move(0, 0);
};

const settle = async (page) => {
  await page.waitForFunction(() => !document.querySelector('.results-updating'), null, { timeout: 30_000 });
  await page.evaluate(() => document.querySelectorAll('details:not([name])').forEach((d) => (d.open = true)));
  await page.waitForTimeout(900);
};

for (const width of [360, 390, 768, 1280]) {
  const page = await browser.newPage({ viewport: { width, height: 860 }, reducedMotion: 'reduce' });
  await seedTour(page);
  await page.goto(srv.url);
  await page.waitForSelector('.wizard');
  const at = (s) => `${width}px ${s}`;
  await audit(page, at('welcome'));
  await page.getByRole('button', { name: 'בואו נתחיל' }).click();
  await page.locator('.wizard input').first().fill('167');
  await page.waitForTimeout(300);
  await audit(page, at('land'));
  await page.getByRole('button', { name: 'המשך' }).click();
  await page.locator('.wizard input').first().fill('350000');
  await page.waitForTimeout(500);
  await audit(page, at('capital'));
  await page.getByRole('button', { name: 'המשך' }).click();
  await page.locator('.wizard input').first().fill('6000');
  await page.waitForTimeout(500);
  await audit(page, at('repayment'));
  await page.getByRole('button', { name: 'המשך' }).click();
  await page.locator('.wizard input[type=radio]').first().check();
  await page.waitForTimeout(500);
  await audit(page, at('goal'));
  await page.getByRole('button', { name: 'המשך' }).click();
  await page.getByText('כן, דירה יחידה').click();
  await page.getByLabel('כמה שילמתם על הקרקע כשנרכשה (₪, סה״כ)?').fill('150000');
  await page.getByLabel('באיזו שנה נרכשה?').fill('2005');
  await page.waitForTimeout(300);
  await audit(page, at('tax'));
  await page.getByRole('button', { name: 'המשך' }).click();
  await page.waitForTimeout(300);
  await audit(page, at('terms'));
  await popups(page, at('terms'));
  const ack = page.locator('.wizard .ack input');
  if (await ack.count()) await ack.first().check();
  await page.getByRole('button', { name: 'המשך' }).click();
  await page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)));
  await audit(page, at('summary'));
  await page.getByRole('button', { name: /הצגת המסלול/ }).click();
  await page.waitForSelector('.priorities', { timeout: 30_000 });
  await settle(page);
  await audit(page, at('results'));
  await popups(page, at('results'));
  // Each guided step (simple view: options only).
  const steps = await page.locator('.results-stepper .rs-btn').count();
  for (let k = 1; k < steps; k += 1) {
    await page.locator('.results-stepper .rs-btn').nth(k).click();
    await page.waitForTimeout(400);
    await audit(page, at(`results step ${k + 1}`));
  }
  await page.locator('.results-stepper .rs-btn').first().click();
  await page.getByRole('switch', { name: /תצוגה מתקדמת/ }).check();
  await page.waitForSelector('#offer-title');
  await settle(page);
  await audit(page, at('advanced'));
  await popups(page, at('advanced'));
  // Advanced view: "all options" — the table, then each option opened in turn (one open at a time).
  await page.locator('.results-stepper').getByText('כל האפשרויות').click();
  await page.waitForTimeout(400);
  await audit(page, at('all options'));
  const toggles = page.locator('.priority-card button.route-toggle');
  for (let k = 1; k < (await toggles.count()); k += 1) {
    await toggles.nth(k).click();
    await page.waitForTimeout(400);
    await audit(page, at(`all options, option ${k + 1} open`));
  }
  await page.locator('.results-stepper .rs-btn').first().click();
  // The detail sections are one accordion: open each in turn and check it.
  const sections = page.locator('details[name="advanced-detail"] > summary');
  for (let k = 0; k < (await sections.count()); k += 1) {
    await sections.nth(k).click();
    await page.waitForTimeout(500);
    const openN = await page.locator('details[name="advanced-detail"][open]').count();
    if (openN !== 1) failures.push(at(`advanced: ${openN} sections open after opening section ${k + 1} (expected 1)`));
    await audit(page, at(`advanced, section ${k + 1} open`));
  }
  await page.close();
}
await browser.close();
srv.close();

if (failures.length) {
  console.error(`layout/e2e: ${failures.length} problems`);
  for (const f of failures.slice(0, 120)) console.error('  ', f);
  process.exit(1);
}
console.log('layout/e2e: OK — no overlap, nothing off-screen or clipped, hints and tooltips on screen, 44 px targets, 14 px text, RTL');
