/**
 * The money timeline of a route: its ledger in milestone buckets (signing, approval / permit, construction, delivery,
 * after delivery), in today's prices with the same rules as the delivery position (`deliveryOf`), so the timeline and
 * the delivery bridge always agree. Loans are placed on the months they are drawn (dated facility flows), at their
 * contracted (nominal) amounts — the same figures as the loan itself.
 */
import { approvalMonth, permitMonth } from '../domain/construction';
import { simulateCashflow } from '../domain/cashflow';
import type { LedgerEntry, ProjectConfig, SimulationResult, StrategyResult } from '../domain/types';

export type MilestoneId = 'signing' | 'approval_permit' | 'approval' | 'permit' | 'construction' | 'delivery' | 'after';

export interface MilestoneItem {
  category: LedgerEntry['category'];
  label: string;
  /** Today's prices. */
  amount: number;
  direction: 'in' | 'out';
}

export interface Milestone {
  id: MilestoneId;
  /** The month the milestone is drawn at (its first month for a span). */
  month: number;
  /** Paid by the owner (incl. a liquidity reserve set aside), today's prices. */
  ownerOut: number;
  /** Received by the owner (excluding a reserve released), today's prices. */
  ownerIn: number;
  /** An unused reserve returned (not income). */
  reserveReleased: number;
  /** Loans drawn in this period (mortgage, secured loan, tax loan) — the loan amounts as contracted (nominal). */
  loansDrawn: number;
  items: MilestoneItem[];
}

/** The simulation with its dated facility flows (re-run once from its stored input when they were not kept). */
export function datedFlows(sim: SimulationResult): SimulationResult {
  return sim.input.recordFlows ? sim : simulateCashflow({ ...sim.input, recordFlows: true });
}

const flowsCache = new WeakMap<SimulationResult, SimulationResult>();

export function routeMilestones(r: StrategyResult, config: ProjectConfig): Milestone[] {
  const plan = r.plan;
  const inflation = config.analysis.inflation;
  const real = (amount: number, month: number, nominal: boolean) => (nominal ? amount * Math.pow(1 + inflation, -month / 12) : amount);
  const approval = approvalMonth(config);
  const permit = permitMonth(config);
  const delivery = plan.completionMonth;
  const merged = approval === permit;
  const bucketOf = (m: number): MilestoneId => {
    if (m <= 0) return 'signing';
    if (m > delivery) return 'after';
    if (m === delivery) return 'delivery';
    if (m <= approval) return merged ? 'approval_permit' : 'approval';
    if (m <= permit) return 'permit';
    return 'construction';
  };
  const monthOf: Record<MilestoneId, number> = {
    signing: 0,
    approval_permit: approval,
    approval,
    permit,
    construction: Math.min(delivery - 1, permit + 1),
    delivery,
    after: delivery + 1,
  };
  const order: MilestoneId[] = ['signing', merged ? 'approval_permit' : 'approval', ...(merged ? [] : (['permit'] as MilestoneId[])), 'construction', 'delivery', 'after'];
  const buckets = new Map<MilestoneId, Milestone>(
    order.map((id) => [id, { id, month: monthOf[id], ownerOut: 0, ownerIn: 0, reserveReleased: 0, loansDrawn: 0, items: [] }]),
  );
  for (const e of plan.ledger) {
    const b = buckets.get(bucketOf(e.month))!;
    const amount = real(e.amount, e.month, e.priceBasis === 'nominal');
    if (e.direction === 'in') {
      if (e.category === 'contingency_release') b.reserveReleased += amount;
      else b.ownerIn += amount;
      b.items.push({ category: e.category, label: e.label, amount, direction: 'in' });
    } else if (e.payer === 'owner' && !e.deferred) {
      // A reserve is set aside before delivery; after delivery `deliveryOf` leaves reserves out.
      if (e.category === 'contingency_reserve' && b.id === 'after') continue;
      b.ownerOut += amount;
      b.items.push({ category: e.category, label: e.label, amount, direction: 'out' });
    }
  }
  let sim = flowsCache.get(r.simulation);
  if (!sim) {
    sim = datedFlows(r.simulation);
    flowsCache.set(r.simulation, sim);
  }
  for (const f of sim.facilityFlows) {
    if (f.kind !== 'draw') continue;
    buckets.get(bucketOf(f.month))!.loansDrawn += f.amount;
  }
  // Keep signing and delivery always; drop empty periods in between.
  return order
    .map((id) => buckets.get(id)!)
    .filter((m) => m.id === 'signing' || m.id === 'delivery' || m.items.length > 0 || m.loansDrawn > 1);
}
