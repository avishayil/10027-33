/**
 * The money timeline (visual plan, Phase 0): every route's ledger in milestone buckets — signing, approval/permit,
 * construction, delivery, after delivery — in today's prices. Its totals must equal the delivery position already
 * shown, so the timeline and the delivery bridge never disagree.
 */
import { describe, expect, it } from 'vitest';
import { PROJECT_CONFIG as C } from '../../src/data/config';
import { analyzeProfile } from '../../src/optimizer/analyze';
import { routeMilestones } from '../../src/optimizer/milestones';
import type { ProjectConfig } from '../../src/domain/types';
import { profile, TERMS } from '../fixtures/profiles';

const grid: { area: number; cap: number; rep: number }[] = [];
for (const area of [167, 334, 500]) for (const cap of [0, 350_000, 1_000_000]) for (const rep of [0, 6000]) grid.push({ area, cap, rep });

describe('route milestones', () => {
  it.each(grid)('$area m², ₪$cap, ₪$rep/month: buckets add up to the delivery position', ({ area, cap, rep }) => {
    const d = analyzeProfile(profile({ landAreaSqm: area, availableCapital: cap, maxMonthlyRepayment: rep }), TERMS, C);
    for (const r of d.results) {
      const ms = routeMilestones(r, C);
      const upTo = ms.filter((m) => m.id !== 'after');
      const after = ms.find((m) => m.id === 'after');
      const sum = (xs: typeof ms, f: (m: (typeof ms)[number]) => number) => xs.reduce((s, m) => s + f(m), 0);
      expect(sum(upTo, (m) => m.ownerIn)).toBeCloseTo(r.delivery.ownerCashIn, 0);
      expect(sum(upTo, (m) => m.ownerOut - m.reserveReleased)).toBeCloseTo(r.delivery.ownerCashOut, 0);
      expect(after?.ownerIn ?? 0).toBeCloseTo(r.delivery.receivablesAfterDelivery, 0);
      expect(after?.ownerOut ?? 0).toBeCloseTo(r.delivery.payablesAfterDelivery, 0);
      // Months never decrease; every bucket has something to show; loans are never negative.
      for (let i = 1; i < ms.length; i += 1) expect(ms[i].month).toBeGreaterThanOrEqual(ms[i - 1].month);
      for (const m of ms) {
        expect(m.loansDrawn).toBeGreaterThanOrEqual(0);
        expect(m.items.length + (m.loansDrawn > 1 ? 1 : 0) + (m.id === 'delivery' || m.id === 'signing' ? 1 : 0)).toBeGreaterThan(0);
      }
    }
  });
  it('approval and the permit are separate milestones (base: 6 and 36 months); merged when they coincide', () => {
    const d = analyzeProfile(profile({ availableCapital: 350_000, maxMonthlyRepayment: 6000 }), TERMS, C);
    const ids = routeMilestones(d.results.find((x) => x.id === 'S02')!, C).map((m) => m.id);
    expect(ids).toContain('approval');
    expect(ids).toContain('permit');
    const same: ProjectConfig = { ...C, timeline: { ...C.timeline, approvalMonths: 24, permitAfterApprovalMonths: 0 } };
    const d2 = analyzeProfile(profile({ availableCapital: 350_000, maxMonthlyRepayment: 6000 }), TERMS, same);
    const ids2 = routeMilestones(d2.results.find((x) => x.id === 'S02')!, same).map((m) => m.id);
    expect(ids2).toContain('approval_permit');
    expect(ids2).not.toContain('permit');
  });
  it('signing and delivery are always present; the delivery milestone is at the completion month', () => {
    const d = analyzeProfile(profile({ availableCapital: 350_000, maxMonthlyRepayment: 6000 }), TERMS, C);
    for (const r of d.results) {
      const ms = routeMilestones(r, C);
      expect(ms[0].id).toBe('signing');
      const del = ms.find((m) => m.id === 'delivery')!;
      expect(del.month).toBe(r.plan.completionMonth);
    }
  });
  it('loans are placed on their draw months and total the drawn amounts (as contracted)', () => {
    const d = analyzeProfile(profile({ availableCapital: 350_000, maxMonthlyRepayment: 6000 }), TERMS, C);
    const r = d.results.find((x) => x.simulation.taxLoanDrawn + x.mortgageRequired > 1000)!;
    const ms = routeMilestones(r, C);
    const drawn = ms.reduce((s, m) => s + m.loansDrawn, 0);
    expect(drawn).toBeGreaterThan(0);
    // The contracted amounts: equal to the facility draws.
    const nominal = r.simulation.facilityFlows.length
      ? r.simulation.facilityFlows.filter((f) => f.kind === 'draw').reduce((s, f) => s + f.amount, 0)
      : Number.POSITIVE_INFINITY;
    if (Number.isFinite(nominal)) expect(drawn).toBeCloseTo(nominal, 0);
    else expect(drawn).toBeGreaterThanOrEqual(r.simulation.taxLoanDrawn - 1);
  });
});
