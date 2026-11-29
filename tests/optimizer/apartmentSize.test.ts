/**
 * rc.14: no route promises a number of rooms — the apartment size is set only in the agreement with the developer.
 * Titles and outcomes say "דירה קטנה" / "דירה גדולה" (smaller than the standard apartment, or not).
 */
import { describe, expect, it } from 'vitest';
import { C_SIM as C } from '../fixtures/configs';
import { analyzeProfile } from '../../src/optimizer/analyze';
import { apartmentSize, apartmentSizes, strategyTitle } from '../../src/optimizer/explain';
import { MODERATE, TERMS } from '../fixtures/profiles';

describe('apartment size words', () => {
  it('below the standard apartment is small; the rest is big', () => {
    expect(apartmentSize(3)).toBe('קטנה');
    expect(apartmentSize(4)).toBe('גדולה');
    expect(apartmentSize(5)).toBe('גדולה');
    expect(apartmentSizes([5, 3])).toBe('דירה קטנה + דירה גדולה');
  });
  it('no route title mentions rooms', () => {
    for (const area of [167, 334]) {
      const d = analyzeProfile({ ...MODERATE, landAreaSqm: area }, TERMS, C);
      const titles = d.results.map(strategyTitle);
      expect(titles.some((t) => /דירה (קטנה|גדולה)/.test(t))).toBe(true);
      for (const t of titles) expect(t).not.toMatch(/חד׳|חדרים/);
    }
  });
});
