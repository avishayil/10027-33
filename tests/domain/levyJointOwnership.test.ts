/**
 * From a user discussion (2026-11-28): the levy is computed from the table's outgoing and incoming values, not from the
 * purchase price; the table's outgoing value includes a 20% joint-ownership (מושע) discount which the assessment may
 * not recognise. And in a combination the capital-gains consideration is the construction services received.
 */
import { describe, expect, it } from 'vitest';
import { PROJECT_CONFIG as C } from '../../src/data/config';
import { applyScenario } from '../../src/data/scenarios';
import { withArrangement } from '../../src/domain/arrangements';
import { calculateRights } from '../../src/domain/rights';
import { assessedLevy } from '../../src/domain/taxation';
import { buildTransactionPlan } from '../../src/domain/transactions';
import { analyzeProfile } from '../../src/optimizer/analyze';
import { profile, TERMS } from '../fixtures/profiles';

const info = calculateRights(167, C, '149');

describe('betterment levy and the joint-ownership discount (167 m², lot 149)', () => {
  it('with the discount (the table as is): 50% × (714,371 − 200,492) ≈ ₪256,939', () => {
    expect(assessedLevy(info, C)).toBeCloseTo(0.5 * (info.table.allocationValue - info.table.incomingValue), 6);
    expect(assessedLevy(info, C)).toBeCloseTo(256_939, -1);
  });
  it('without it: 50% × (714,371 ÷ 0.8 − 200,492) ≈ ₪346,236', () => {
    expect(assessedLevy(info, C, 0)).toBeCloseTo(0.5 * (info.table.allocationValue / 0.8 - info.table.incomingValue), 6);
    expect(assessedLevy(info, C, 0)).toBeCloseTo(346_236, -1);
  });
  it('the conservative scenario assumes the discount is not recognised; the result shows the range', () => {
    expect(assessedLevy(info, applyScenario(C, 'adverse'))).toBeCloseTo(assessedLevy(info, C, 0), 6);
    const d = analyzeProfile(profile({ lotId: '149', availableCapital: 800_000, maxMonthlyRepayment: 8000 }), TERMS, C);
    expect(d.levyJointOwnership.withDiscount).toBeCloseTo(256_939, -1);
    expect(d.levyJointOwnership.withoutDiscount).toBeCloseTo(346_236, -1);
  });
});

describe('capital gains in a combination: on the construction services received', () => {
  it('the breakdown reconciles: consideration − purchase cost − levy = gain; tax = gain × rate', () => {
    const cfg = withArrangement(C, 'gross');
    const R = info.apartmentEquivalents;
    const p = profile({ lotId: '149', availableCapital: 300_000, acquisitionBasis: 300_000 });
    const plan = buildTransactionPlan({ id: 'S02', type: 'S02', targetApartments: 0, legs: [{ kind: 'combination', rights: R }] }, { info, profile: p, terms: { ...TERMS, combinationPct: 0.4 }, config: cfg });
    const b = plan.combinationTaxBasis!;
    expect(b.gain).toBeCloseTo(b.consideration - b.deductibleCosts - b.deductibleLevy - b.purchaseCost, 6);
    // The consideration is far above 60% of the land's value — it is the value of the building received.
    expect(b.consideration).toBeGreaterThan(0.6 * info.table.allocationValue);
    const owner = plan.ledger.filter((e) => e.category === 'capital_gains_tax' && e.payer === 'owner').reduce((s, e) => s + e.amount, 0);
    expect(owner).toBeCloseTo(b.gain * b.rate, 4);
  });
});
