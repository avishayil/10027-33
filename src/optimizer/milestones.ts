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
  /**
   * New borrowing in this period: the rise of the running peak of the debt (draws less repayments). A loan drawn and
   * repaid early (a bridge refinanced, a loan repaid from a sale) is counted once. Totals the route's loan
   * (`mortgageRequired`, the peak debt), so the timeline and "money from you" show the same loan.
   */
  newBorrowing: number;
  /** Tax-loan interest added to the loan in this period (capitalised, not paid) — part of the peak debt. */
  interestAdded: number;
  /** What the owner pays in this period, by kind (one line per kind, in today's prices). Totals `ownerOut`. */
  parts: MilestonePart[];
  items: MilestoneItem[];
}

export interface MilestonePart {
  category: LedgerEntry['category'];
  label: string;
  amount: number;
}

/** Short, plain names for what the owner pays (the timeline's breakdown). */
export const PART_LABELS: Partial<Record<LedgerEntry['category'], string>> = {
  betterment_levy: 'היטל השבחה',
  capital_gains_tax: 'מס שבח',
  services_vat: 'מע״מ על שירותי הבנייה',
  purchase_tax: 'מס רכישה',
  transaction_costs: 'עלויות עסקה',
  construction: 'תשלום ליזם על הבנייה',
  completion_payment: 'תשלום השלמה ליזם',
  rights_purchase: 'קניית זכויות מבעלים אחרים',
  fraction_settlement: 'תשלום איזון על חלק דירה',
  contingency_reserve: 'רזרבה לבלתי צפוי (חוזרת אם לא נוצלה)',
};
/** The order of the breakdown: taxes first, then payments to the developer, then the rest. */
const PART_ORDER: LedgerEntry['category'][] = [
  'betterment_levy',
  'capital_gains_tax',
  'services_vat',
  'purchase_tax',
  'construction',
  'completion_payment',
  'rights_purchase',
  'fraction_settlement',
  'transaction_costs',
  'contingency_reserve',
];

/** The simulation with its dated facility flows (re-run once from its stored input when they were not kept). */
export function datedFlows(sim: SimulationResult): SimulationResult {
  return sim.input.recordFlows ? sim : simulateCashflow({ ...sim.input, recordFlows: true });
}

const flowsCache = new WeakMap<SimulationResult, SimulationResult>();

export interface BorrowingStep {
  month: number;
  /** Money borrowed (a rise of the peak debt from a draw). */
  borrowed: number;
  /** Tax-loan interest added to the balance (a rise of the peak debt from capitalised interest). */
  interestAdded: number;
}

/**
 * How the peak debt (the route's loan, `mortgageRequired`) builds up, month by month: each rise of the running peak of
 * the debt — draws and capitalised tax-loan interest, less repayments — split into money borrowed and interest added.
 * A loan drawn and repaid early (a bridge refinanced, a loan repaid from a sale) is counted once. The steps total the
 * peak debt, so the timeline and "money from you" show the same loan.
 */
export function borrowingSteps(simulation: SimulationResult): BorrowingStep[] {
  let sim = flowsCache.get(simulation);
  if (!sim) {
    sim = datedFlows(simulation);
    flowsCache.set(simulation, sim);
  }
  const byMonth = new Map<number, { draw: number; interest: number; repay: number }>();
  for (const f of sim.facilityFlows) {
    const capitalised = f.kind === 'interest' && f.facility === 'tax_loan';
    if (f.kind !== 'draw' && f.kind !== 'repayment' && !capitalised) continue;
    const x = byMonth.get(f.month) ?? { draw: 0, interest: 0, repay: 0 };
    if (f.kind === 'draw') x.draw += f.amount;
    else if (capitalised) x.interest += f.amount;
    else x.repay += f.amount;
    byMonth.set(f.month, x);
  }
  const out: BorrowingStep[] = [];
  let debt = 0;
  let peak = 0;
  for (const [month, x] of [...byMonth.entries()].sort((a, b) => a[0] - b[0])) {
    // Draws and accrued interest before the month's repayments; the rise is split in proportion.
    const added = x.draw + x.interest;
    debt += added;
    if (debt > peak && added > 0) {
      const rise = debt - peak;
      out.push({ month, borrowed: (rise * x.draw) / added, interestAdded: (rise * x.interest) / added });
      peak = debt;
    }
    debt -= x.repay;
  }
  return out;
}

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
    order.map((id) => [id, { id, month: monthOf[id], ownerOut: 0, ownerIn: 0, reserveReleased: 0, loansDrawn: 0, newBorrowing: 0, interestAdded: 0, parts: [], items: [] }]),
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
  for (const s of borrowingSteps(sim)) {
    const b = buckets.get(bucketOf(s.month))!;
    b.newBorrowing += s.borrowed;
    // Tax-loan interest is posted at the year's end; what lands after delivery accrued up to it.
    (b.id === 'after' ? buckets.get('delivery')! : b).interestAdded += s.interestAdded;
  }
  for (const b of buckets.values()) {
    const by = new Map<LedgerEntry['category'], MilestonePart>();
    for (const it of b.items) {
      if (it.direction !== 'out') continue;
      const part = by.get(it.category) ?? { category: it.category, label: PART_LABELS[it.category] ?? it.label, amount: 0 };
      part.amount += it.amount;
      by.set(it.category, part);
    }
    const rank = (c: LedgerEntry['category']) => (PART_ORDER.includes(c) ? PART_ORDER.indexOf(c) : PART_ORDER.length);
    b.parts = [...by.values()].sort((a, c) => rank(a.category) - rank(c.category));
  }
  // Keep signing and delivery always; drop empty periods in between.
  return order
    .map((id) => buckets.get(id)!)
    .filter((m) => m.id === 'signing' || m.id === 'delivery' || m.items.length > 0 || m.loansDrawn > 1 || m.newBorrowing > 1 || m.interestAdded > 1);
}
