/**
 * Capital-gains tax on the real gain: the consideration less the betterment levy, the costs and the purchase price
 * indexed to the consumer price index (the inflationary amount is not taxed; before 1994 it is taxed at 10%). Also the
 * levy on the land you keep in a combination counts as cost when that part (the fraction) is later sold.
 */
import { describe, expect, it } from 'vitest';
import { PROJECT_CONFIG as C } from '../../src/data/config';
import { CPI_DEC_CHANGES, cpiFactor, cpiFactorTo1993 } from '../../src/data/cpi';
import { calculateRights } from '../../src/domain/rights';
import { capitalGainsReserve, levyPerRight } from '../../src/domain/taxation';
import { constructionServiceTaxValuePerApartment } from '../../src/domain/construction';
import { analyzeProfile } from '../../src/optimizer/analyze';
import { profile, TERMS } from '../fixtures/profiles';

const info = calculateRights(167, C);
const cg = (over: Parameters<typeof profile>[0], levy = 0) =>
  capitalGainsReserve({ consideration: 1_000_000, deductibleCosts: 20_000, deductibleLevy: levy, rightsPortion: info.apartmentEquivalents, info, profile: profile(over), config: C }).used;

describe('consumer price index', () => {
  it('compounds the December-to-December changes from the purchase year to today', () => {
    // 2015 → today: half of 2015, all of 2016…2025, and 2026 to date.
    const f = cpiFactor(2015);
    let expected = Math.pow(1 + CPI_DEC_CHANGES[2015], 0.5);
    for (let y = 2016; y <= 2025; y += 1) expected *= 1 + CPI_DEC_CHANGES[y];
    expect(f).toBeGreaterThan(expected); // plus 2026 to date (positive)
    expect(f / expected).toBeCloseTo(105.3 / 103.6, 3);
    // Published figures: 2022 5.3%, 2023 3.0%, 2024 3.2%, 2025 2.6%.
    expect(CPI_DEC_CHANGES[2022]).toBeCloseTo(0.053, 6);
    expect(CPI_DEC_CHANGES[2025]).toBeCloseTo(0.026, 6);
    expect(cpiFactor(2026)).toBeGreaterThan(1);
    expect(cpiFactor(2026)).toBeLessThan(1.02);
  });
  it('the factor to the end of 1993 exists only for purchases before 1994', () => {
    expect(cpiFactorTo1993(2000)).toBe(1);
    expect(cpiFactorTo1993(1990)).toBeGreaterThan(1.5);
  });
});

describe('real gain', () => {
  it('indexing the purchase price lowers the tax; a later purchase indexes less', () => {
    const nominal = cg({ acquisitionBasis: 300_000 });
    const real2010 = cg({ acquisitionBasis: 300_000, acquisitionYear: 2010 });
    const real2020 = cg({ acquisitionBasis: 300_000, acquisitionYear: 2020 });
    expect(real2010).toBeLessThan(real2020);
    expect(real2020).toBeLessThan(nominal);
    // Exactly: (consideration − costs − basis × index) × 25%.
    expect(real2010).toBeCloseTo((1_000_000 - 20_000 - 300_000 * cpiFactor(2010)) * C.taxation.indicativeCapitalGainsRate, 2);
  });
  it('the betterment levy is deducted', () => {
    const without = cg({ acquisitionBasis: 300_000, acquisitionYear: 2010 });
    const withLevy = cg({ acquisitionBasis: 300_000, acquisitionYear: 2010 }, 100_000);
    expect(without - withLevy).toBeCloseTo(100_000 * C.taxation.indicativeCapitalGainsRate, 2);
  });
  it('before 1994 the inflationary amount up to 1993 is taxed at 10%', () => {
    const t = cg({ acquisitionBasis: 100_000, acquisitionYear: 1990 });
    const gain = 1_000_000 - 20_000 - 100_000 * cpiFactor(1990);
    const pre = 100_000 * (cpiFactorTo1993(1990) - 1);
    expect(t).toBeCloseTo(gain * C.taxation.indicativeCapitalGainsRate + pre * 0.1, 2);
  });
  it('a loss after indexing is no tax', () => {
    expect(cg({ acquisitionBasis: 2_000_000, acquisitionYear: 2000 })).toBe(0);
  });
});

describe('combination fraction', () => {
  it('when the fraction is sold, its cost includes the levy on the land you kept and the indexed purchase price', () => {
    const P = profile({ availableCapital: 800_000, maxMonthlyRepayment: 8000, acquisitionBasis: 200_000, acquisitionYear: 2005 });
    const d = analyzeProfile(P, TERMS, C);
    const r = d.results.find((x) => x.strategyType === 'S02C')!;
    const amount = r.ledger.filter((e) => e.category === 'fraction_settlement').reduce((s, e) => s + e.amount, 0);
    const tax = r.ledger.filter((e) => e.label === 'מס שבח על הפיצוי (רזרבה)').reduce((s, e) => s + e.amount, 0);
    const share = r.plan.fractionSettled!.share;
    const R = d.rights.apartmentEquivalents;
    const perEq = constructionServiceTaxValuePerApartment(C) + (200_000 * cpiFactor(2005)) / R + levyPerRight(d.rights, C);
    expect(amount).toBeGreaterThan(0);
    expect(tax).toBeCloseTo(Math.max(0, amount - share * perEq) * C.taxation.indicativeCapitalGainsRate, 0);
  });
});
