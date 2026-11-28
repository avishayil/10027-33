/**
 * The Excel export: the sheets, the formulas (with the app's values cached), right-to-left views, and every "check"
 * cell at 0 — the sheet's formulas reproduce the app's results (rights, levy, capital-gains tax, delivery position,
 * each route and each cash-flow summary).
 */
import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { PROJECT_CONFIG as C } from '../../src/data/config';
import { buildWorkbook } from '../../src/export/workbook';
import { analyzeProfile } from '../../src/optimizer/analyze';
import { profile, TERMS } from '../fixtures/profiles';

const build = (over: Parameters<typeof profile>[0]) => {
  const p = profile(over);
  const result = analyzeProfile(p, TERMS, C);
  const bytes = buildWorkbook({ result, profile: p, terms: TERMS, config: C, id: 'test', computedAt: '2026-11-28T12:00:00Z', build: 'test', soleHome: 'yes' });
  return unzipSync(bytes);
};

const sheets = (files: Record<string, Uint8Array>) => Object.keys(files).filter((k) => k.startsWith('xl/worksheets/sheet')).map((k) => strFromU8(files[k]));
/** Cached values of cells whose style is the "check" role (bold green, dec2) — found via the check formula shape. */
const checks = (xml: string) => [...xml.matchAll(/<c r="([A-Z]+\d+)" s="\d+"><f>([A-Z]+\d+-[A-Z]+\d+)<\/f><v>([^<]+)<\/v><\/c>/g)].map((m) => ({ at: m[1], f: m[2], v: Number(m[3]) }));

describe('Excel export', () => {
  for (const over of [
    { availableCapital: 350_000, maxMonthlyRepayment: 6000, acquisitionBasis: 150_000, acquisitionYear: 2005 },
    { landAreaSqm: 334, availableCapital: 1_000_000, maxMonthlyRepayment: 10_000 },
    { availableCapital: 0, maxMonthlyRepayment: 0, acquisitionBasis: 80_000, acquisitionYear: 1990 },
  ]) {
    it(`a valid workbook whose formulas reproduce the app (${JSON.stringify(over)})`, () => {
      const files = build(over);
      expect(Object.keys(files)).toEqual(expect.arrayContaining(['[Content_Types].xml', 'xl/workbook.xml', 'xl/styles.xml', 'xl/worksheets/sheet1.xml']));
      const wb = strFromU8(files['xl/workbook.xml']);
      for (const name of ['קרא אותי', 'קלטים', 'הנחות', 'מדד', 'חישובים', 'מס שבח', 'מסלולים', 'תזרים 1']) expect(wb).toContain(`name="${name}"`);
      const xs = sheets(files);
      for (const x of xs) expect(x).toContain('rightToLeft="1"');
      const formulas = xs.reduce((n, x) => n + (x.match(/<f>/g)?.length ?? 0), 0);
      expect(formulas).toBeGreaterThan(100);
      const all = xs.flatMap(checks);
      expect(all.length).toBeGreaterThan(10);
      for (const c of all) expect(Math.abs(c.v)).toBeLessThan(0.5);
      // Designed: the dashboard first, native charts (registered parts), tab colours, data bars, no gridlines there.
      expect(wb.indexOf('name="לוח בקרה"')).toBeLessThan(wb.indexOf('name="קרא אותי"'));
      const charts = Object.keys(files).filter((k) => /^xl\/charts\/chart\d+\.xml$/.test(k));
      expect(charts.length).toBeGreaterThanOrEqual(4);
      const types = strFromU8(files['[Content_Types].xml']);
      for (const c of charts) expect(types).toContain(`/${c}`);
      expect(Object.keys(files)).toEqual(expect.arrayContaining(['xl/drawings/drawing1.xml', 'xl/worksheets/_rels/sheet1.xml.rels']));
      expect(xs[0]).toContain('showGridLines="0"');
      expect(xs.join('')).toContain('<tabColor');
      expect(xs.join('')).toContain('type="dataBar"');
      for (const c of charts) {
        const x = strFromU8(files[c]);
        expect(x).toContain('<c:roundedCorners val="0"/>');
        expect(x).not.toMatch(/<c:delete val="1"\/>/);
      }
      // Arial throughout.
      expect(strFromU8(files['xl/styles.xml'])).not.toMatch(/<name val="(?!Arial)/);
    });
  }
  it('escapes text (no raw < or & from labels)', () => {
    const xs = sheets(build({ availableCapital: 350_000, maxMonthlyRepayment: 6000 }));
    for (const x of xs) expect(x).not.toMatch(/<t xml:space="preserve">[^<]*&(?!amp;|lt;|gt;|quot;)/);
  });
});

describe('Excel export credit', () => {
  it('names the author in the file properties and on the read-me sheet', () => {
    const files = build({});
    expect(strFromU8(files['docProps/core.xml'])).toContain('<dc:creator>Avishay Bar</dc:creator>');
    const text = Object.entries(files).filter(([k]) => k.startsWith('xl/')).map(([, v]) => strFromU8(v)).join('\n');
    expect(text).toContain('נבנה על ידי אבישי בר (Avishay Bar)');
    expect(text).toContain('כל הזכויות שמורות');
  });
});
