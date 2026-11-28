/**
 * Selling rights to other owners in the lot (the counterpart of buying complementary rights from them). The price
 * between owners is unknown, so these routes are price-conditional: they show the price they need, never a
 * recommendation. Before approval the buyer takes the levy on the rights bought; the developer's books are unchanged
 * (the buyer becomes an ordinary owner in the lot).
 */
import { describe, expect, it } from 'vitest';
import { PROJECT_CONFIG as C } from '../../src/data/config';
import { rightsAllocation } from '../../src/domain/rightsAllocation';
import { analyzeProfile, priceDependencyOf } from '../../src/optimizer/analyze';
import { generateStrategies } from '../../src/optimizer/generate';
import { calculateRights } from '../../src/domain/rights';
import { profile, TERMS } from '../fixtures/profiles';

const P = profile({ availableCapital: 800_000, maxMonthlyRepayment: 8000 });

describe('peer sale routes', () => {
  it('a full sale to other owners, and (when the combination yields whole apartments) a combination for them with the surplus sold', () => {
    const info = calculateRights(167, C);
    const at45 = generateStrategies(info, { ...TERMS, combinationPct: 0.45 }, C);
    const full = at45.find((c) => c.type === 'S15')!;
    expect(full.legs).toEqual([{ kind: 'sell_rights', rights: info.apartmentEquivalents, market: 'other_owners' }]);
    const part = at45.find((c) => c.type === 'S15C')!;
    const comb = part.legs.find((l) => l.kind === 'combination')!;
    const sold = part.legs.find((l) => l.kind === 'sell_rights')!;
    // floor(2.6375 × 0.45) = 1 whole apartment needs 1 / 0.45 rights; the rest is sold to other owners.
    expect(comb.kind === 'combination' && comb.rights).toBeCloseTo(1 / 0.45, 9);
    expect(sold.kind === 'sell_rights' && sold.rights).toBeCloseTo(info.apartmentEquivalents - 1 / 0.45, 9);
    // At 35% the combination gives no whole apartment: no partial peer-sale route.
    expect(generateStrategies(info, TERMS, C).some((c) => c.type === 'S15C')).toBe(false);
  });
  it('depends on the unknown price between owners (a minimum you would accept)', () => {
    const d = analyzeProfile(P, TERMS, C);
    const r = d.results.find((x) => x.strategyType === 'S15')!;
    expect(priceDependencyOf(r.candidate, r.plan, C)).toBe('peer_price');
    const t = d.priceConditional.find((x) => x.result.id === r.id);
    expect(t?.threshold.direction).toBe('min');
    expect(d.ranked.some((x) => x.strategyType === 'S15' || x.strategyType === 'S15C')).toBe(false);
  });
  it('the ledger: paid at signing by other owners; levy passes to the buyer; capital-gains reserve on the owner', () => {
    const r = analyzeProfile(P, TERMS, C).results.find((x) => x.strategyType === 'S15')!;
    const proceeds = r.ledger.filter((e) => e.category === 'sale_proceeds');
    expect(proceeds).toHaveLength(1);
    expect(proceeds[0].month).toBe(0);
    expect(proceeds[0].counterparty).toBe('other_owners');
    const levy = r.ledger.filter((e) => e.category === 'betterment_levy');
    expect(levy.every((e) => e.payer === 'buyer' && e.amount === 0)).toBe(true);
    expect(r.ledger.some((e) => e.category === 'capital_gains_tax' && e.payer === 'owner')).toBe(true);
  });
  it('every right is accounted for: sold to other owners', () => {
    const d = analyzeProfile(P, { ...TERMS, combinationPct: 0.45 }, C);
    for (const r of d.results.filter((x) => x.strategyType === 'S15' || x.strategyType === 'S15C')) {
      const a = rightsAllocation(r, d.rights.apartmentEquivalents);
      expect(a.unaccounted).toBeCloseTo(0, 9);
      expect(a.parts.some((p) => p.kind === 'sold_other_owners')).toBe(true);
    }
  });
  it('the developer pays nothing for rights sold to other owners (they stay in the lot with an ordinary owner)', () => {
    const d = analyzeProfile(P, { ...TERMS, combinationPct: 0.45 }, C);
    const part = d.results.find((x) => x.strategyType === 'S15C')!;
    const comb = d.results.find((x) => x.id === 'S02')!;
    // Same lot margin as the full combination: the surplus rights are combined by their new owner instead.
    expect(part.developerLot?.margin ?? 0).toBeCloseTo(comb.developerLot?.margin ?? 0, 3);
  });
});
