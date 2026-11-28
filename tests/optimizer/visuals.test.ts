/**
 * Pure helpers behind the visual outputs (visual plan, Phase 0). Each visual reads one of these, so a picture can
 * never say something the numbers do not.
 */
import { describe, expect, it } from 'vitest';
import { PROJECT_CONFIG as C } from '../../src/data/config';
import { getLot } from '../../src/data/parcel33';
import { calculateRights } from '../../src/domain/rights';
import { analyzeProfile } from '../../src/optimizer/analyze';
import { RISK_LABELS, riskFactors, riskLevel } from '../../src/optimizer/explain';
import { priorityRoutes } from '../../src/optimizer/families';
import { capitalLadder, combinationThresholds, dealFlow, mortgageLadder, outcomeOf, pictogramUnits, pocketItems, towerCells } from '../../src/optimizer/visuals';
import { profile, TERMS } from '../fixtures/profiles';

const P = profile({ availableCapital: 350_000, maxMonthlyRepayment: 6000 });

describe('pictogram units', () => {
  it('whole + partial = the value; capped with an overflow count', () => {
    for (const v of [0, 0.3, 1, 2.64, 7.999, 15.2]) {
      const p = pictogramUnits(v, 12);
      expect(p.whole + p.partial + p.overflow).toBeCloseTo(v, 9);
      expect(p.partial).toBeGreaterThanOrEqual(0);
      expect(p.partial).toBeLessThan(1);
      expect(p.whole).toBeLessThanOrEqual(12);
    }
    expect(pictogramUnits(2.64)).toMatchObject({ whole: 2, overflow: 0 });
    expect(pictogramUnits(-1)).toEqual({ whole: 0, partial: 0, overflow: 0 });
  });
});

describe('outcome of a route', () => {
  it('matches the plan and the delivery position', () => {
    const d = analyzeProfile(P, TERMS, C);
    for (const r of d.results) {
      const o = outcomeOf(r);
      expect(o.wholeApartments).toBe(r.plan.wholeApartmentsRetained);
      expect(o.rooms).toEqual(r.plan.apartmentRooms);
      expect(o.fraction).toBeCloseTo(r.plan.fractionalShare, 9);
      expect(o.settledFraction).toBeCloseTo(r.plan.fractionSettled?.share ?? 0, 9);
      expect(o.netPosition).toBe(r.delivery.netPosition);
      expect(o.cashNet).toBeCloseTo(r.delivery.ownerCashIn - r.delivery.ownerCashOut, 6);
      expect(o.priceDependent).toBe(r.priceDependency !== null);
    }
  });
});

describe('pocket items', () => {
  it('lists the reasons money leaves your pocket, each positive', () => {
    const d = analyzeProfile(P, TERMS, C);
    const r = d.results.find((x) => x.id === 'S02')!;
    const items = pocketItems(r);
    expect(items.length).toBeGreaterThan(0);
    for (const i of items) expect(i.amount).toBeGreaterThan(1);
    expect(items.map((i) => i.id)).toContain('capital_gains');
  });
});

describe('deal flow', () => {
  it('starts with your rights and ends with what you get', () => {
    const d = analyzeProfile(P, TERMS, C);
    const R = d.rights.apartmentEquivalents;
    for (const r of d.results) {
      const f = dealFlow(r, R, TERMS.combinationPct);
      expect(f.length).toBeGreaterThanOrEqual(2);
      expect(f[0].id).toBe('rights');
      expect(f[f.length - 1].id).toBe('result');
      for (const s of f) expect(s.label.length).toBeGreaterThan(0);
    }
  });
});

describe('ladders', () => {
  it('capital: fits ⇔ the capital needed is within what you have', () => {
    const d = analyzeProfile(P, TERMS, C);
    const rungs = capitalLadder(priorityRoutes(d, 'balanced'), 350_000);
    expect(rungs.length).toBeGreaterThan(0);
    for (const x of rungs) if (x.required !== null) expect(x.reachable).toBe(x.required <= 350_000 + 1);
    const known = rungs.filter((x) => x.required !== null).map((x) => x.required!);
    expect([...known].sort((a, b) => a - b)).toEqual(known);
  });
  it('mortgage: the loan each route needs against the loan you can carry', () => {
    const d = analyzeProfile(P, TERMS, C);
    const rungs = mortgageLadder(priorityRoutes(d, 'balanced'), 6000);
    for (const x of rungs) if (x.monthly !== null) expect(x.reachable).toBe(x.monthly <= 6000 + 1);
  });
});

describe('combination thresholds', () => {
  it('the % at which the combination alone gives k whole apartments, inside the slider range', () => {
    const R = calculateRights(167, C).apartmentEquivalents;
    const t = combinationThresholds(R, { min: 0.25, max: 0.45 });
    expect(t.length).toBeGreaterThan(0);
    for (const x of t) {
      expect(x.pct * R).toBeCloseTo(x.apartments, 9);
      expect(x.pct).toBeGreaterThanOrEqual(0.25);
      expect(x.pct).toBeLessThanOrEqual(0.45);
    }
    expect(t[0].apartments).toBe(1);
  });
});

describe('tower cells', () => {
  it('the lot as standard apartments by floor, with your rights highlighted', () => {
    const info = calculateRights(167, C);
    const lot = getLot(C.rights.tableVersion, info.lotId);
    const t = towerCells(lot, info.apartmentEquivalents, C);
    expect(t.floors).toBe(lot.floors);
    expect(t.cells).toBe(Math.round(lot.residentialArea / C.construction.apartmentSizeSqm));
    expect(t.perFloor * t.floors).toBeGreaterThanOrEqual(t.cells);
    expect(t.highlight).toBeCloseTo(info.apartmentEquivalents, 9);
  });
});

describe('risk factors', () => {
  it('sum to exactly the risk level the app already shows', () => {
    for (const cap of [0, 350_000, 1_000_000])
      for (const rep of [0, 6000]) {
        const d = analyzeProfile(profile({ availableCapital: cap, maxMonthlyRepayment: rep }), TERMS, C);
        for (const r of d.results) {
          const f = riskFactors(r);
          expect(f).toHaveLength(4);
          const lvl = riskLevel(r);
          expect(f.filter((x) => x.on).map((x) => x.text)).toEqual(lvl.reasons);
          expect(RISK_LABELS[lvl.level]).toBeTruthy();
        }
      }
  });
});

describe('funding need (taxes before delivery vs your money)', () => {
  it('334 m², ₪1M, ₪10K/month, gross: the taxes before delivery exceed the capital; the gap is what must be borrowed', async () => {
    const { fundingNeed } = await import('../../src/optimizer/visuals');
    const p = profile({ landAreaSqm: 334, availableCapital: 1_000_000, maxMonthlyRepayment: 10_000 });
    const d = analyzeProfile(p, TERMS, C);
    const c = d.conditionalRecommendation!;
    expect(c.kind).toBe('funding');
    const n = fundingNeed(c.result, d, p)!;
    expect(n.taxes.levy).toBeGreaterThan(400_000);
    expect(n.taxes.capitalGains).toBeGreaterThan(400_000);
    expect(n.taxes.vat).toBeGreaterThan(300_000);
    expect(n.total).toBeCloseTo(n.taxes.levy + n.taxes.capitalGains + n.taxes.vat + n.taxes.other, 6);
    expect(n.own).toBe(1_000_000);
    expect(n.gap).toBeCloseTo(Math.max(0, n.total - n.own), 6);
    expect(n.gap).toBeGreaterThan(400_000);
    expect(n.basisUnknown).toBe(true);
    // Every way to borrow it is listed; the one the calculation assumed is marked.
    expect(n.options.map((o) => o.id)).toEqual(expect.arrayContaining(['tax_loan', 'bank_loan', 'deferral']));
    expect(n.options.filter((o) => o.assumed)).toHaveLength(1);
  });
  it('with another property, the secured loan is listed and assumed — alongside the tax loan and a bank loan', async () => {
    const { fundingNeed } = await import('../../src/optimizer/visuals');
    const p = profile({ landAreaSqm: 334, availableCapital: 1_000_000, maxMonthlyRepayment: 10_000, soleHome: false });
    const d = analyzeProfile(p, TERMS, C);
    const n = fundingNeed(d.conditionalRecommendation!.result, d, p)!;
    expect(n.options.find((o) => o.id === 'other_property')?.assumed).toBe(true);
    expect(n.options.map((o) => o.id)).toEqual(expect.arrayContaining(['tax_loan', 'bank_loan', 'other_property']));
  });
});

describe('gross deal: the developer pays no tax at all', () => {
  it('no route has the developer paying the levy, and no summary direction is conditional on other tax terms', () => {
    for (const over of [
      { availableCapital: 0, maxMonthlyRepayment: 0 },
      { availableCapital: 50_000, maxMonthlyRepayment: 3000 },
      { availableCapital: 350_000, maxMonthlyRepayment: 6000 },
      { landAreaSqm: 334, availableCapital: 1_000_000, maxMonthlyRepayment: 10_000 },
    ]) {
      const d = analyzeProfile(profile(over), TERMS, C);
      expect(C.commercial.taxArrangement).toBe('gross');
      for (const r of [...d.results, ...(d.conditionalRecommendation ? [d.conditionalRecommendation.result] : [])]) {
        expect(r.levy.developer).toBe(0);
        expect(r.ledger.some((e) => e.category === 'betterment_levy' && e.payer === 'developer' && e.amount > 0)).toBe(false);
      }
      expect(d.conditionalRecommendation?.kind ?? 'none').not.toBe('arrangement');
    }
  });
});

describe('no-approval exposure as a risk', () => {
  it('only a material amount counts, and the text says the land stays yours and what could be lost', async () => {
    const { MATERIAL_EXPOSURE } = await import('../../src/optimizer/explain');
    for (const over of [{ availableCapital: 350_000, maxMonthlyRepayment: 6000 }, { landAreaSqm: 334, availableCapital: 1_000_000, maxMonthlyRepayment: 10_000 }]) {
      const d = analyzeProfile(profile(over), TERMS, C);
      for (const r of d.results) {
        const f = riskFactors(r).find((x) => x.id === 'approval')!;
        expect(f.on).toBe(r.noApproval.unprotected > MATERIAL_EXPOSURE);
        if (f.on) expect(f.text).toContain('הקרקע נשארת שלכם');
      }
    }
  });
});

describe('assumption board follows the household', () => {
  it('the entitlement tile uses the chosen lot and the household area', async () => {
    const { keyAssumptions } = await import('../../src/content/keyAssumptions');
    const t150 = keyAssumptions({ areaSqm: 334, lotId: '150' }).find((x) => x.id === 'entitlement')!;
    expect(t150.label).toContain('מגרש 150');
    expect(t150.label).not.toContain('149');
    expect(t150.figure).toBe(calculateRights(334, C, '150').apartmentEquivalents.toLocaleString('he-IL', { maximumFractionDigits: 2, minimumFractionDigits: 2 }));
    const none = keyAssumptions().find((x) => x.id === 'entitlement')!;
    expect(none.label).toContain('ברירת מחדל');
  });
});

describe('what you give vs what you get', () => {
  it('the money given and received nets to exactly the position at delivery; the land is listed in housing units', async () => {
    const { giveGet } = await import('../../src/optimizer/visuals');
    for (const over of [{ availableCapital: 350_000, maxMonthlyRepayment: 6000 }, { landAreaSqm: 334, availableCapital: 1_000_000, maxMonthlyRepayment: 10_000 }]) {
      const d = analyzeProfile(profile(over), TERMS, C);
      for (const r of d.results) {
        const g = giveGet(r, d.rights.apartmentEquivalents, d.rights.landAreaSqm);
        expect(g.getTotal - g.giveTotal).toBeCloseTo(r.delivery.netPosition, 0);
        expect(g.give.own + g.give.loans).toBeCloseTo(g.giveTotal, 6);
        expect(g.give.interest).toBeLessThanOrEqual(g.give.own + 1e-6);
        expect(g.give.own).toBeGreaterThanOrEqual(0);
        expect(g.land.units).toBeCloseTo(d.rights.apartmentEquivalents, 9);
      }
    }
  });
});
