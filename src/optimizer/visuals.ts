/**
 * Pure helpers behind the visual outputs. Every picture reads one of these, so a pictogram, ladder or flow can never
 * say something the numbers do not. No React here — unit-tested in tests/optimizer/visuals.test.ts.
 */
import { rightsAllocation } from '../domain/rightsAllocation';
import type { ProjectConfig, StrategyResult } from '../domain/types';
import { formatCompactCurrency, formatNumber } from '../utils/format';
import type { PriorityRoute, RouteOption } from './families';

/** Units for a pictogram: whole icons, one partly filled icon, and what does not fit the cap. */
export function pictogramUnits(value: number, cap = 12): { whole: number; partial: number; overflow: number } {
  if (!(value > 1e-9)) return { whole: 0, partial: 0, overflow: 0 };
  const whole = Math.floor(value + 1e-9);
  const partial = Math.max(0, value - whole);
  if (whole <= cap) return { whole, partial: partial < 1e-9 ? 0 : partial, overflow: 0 };
  return { whole: cap, partial: 0, overflow: value - cap };
}

export interface Outcome {
  wholeApartments: number;
  rooms: number[];
  /** The part of an apartment left (joint ownership), before any settlement. */
  fraction: number;
  /** How the fraction is settled: cash from the developer, a pooled unit sold, or kept as joint ownership. */
  fractionMode: 'cash' | 'pool' | 'kept' | null;
  /** The part of an apartment settled in money (cash buy-back or a pooled unit sold); 0 when none. */
  settledFraction: number;
  /** Cash received minus cash paid up to delivery (today's prices). */
  cashNet: number;
  debtAtDelivery: number;
  netPosition: number;
  priceDependent: boolean;
}

/** What the owner ends up with on this route. */
export function outcomeOf(r: StrategyResult): Outcome {
  const p = r.plan;
  const fraction = p.fractionalShare;
  return {
    wholeApartments: p.wholeApartmentsRetained,
    rooms: p.apartmentRooms,
    fraction,
    fractionMode: fraction > 1e-6 ? (p.fractionSettled?.mode ?? 'kept') : p.fractionSettled ? p.fractionSettled.mode : null,
    settledFraction: p.fractionSettled?.share ?? 0,
    cashNet: r.delivery.ownerCashIn - r.delivery.ownerCashOut,
    debtAtDelivery: r.delivery.debtAtDelivery,
    netPosition: r.delivery.netPosition,
    priceDependent: r.priceDependency !== null,
  };
}

export type PocketId = 'capital_gains' | 'services_vat' | 'construction' | 'purchase_tax' | 'tax_loan';
export interface PocketItem {
  id: PocketId;
  label: string;
  amount: number;
  sub?: string;
}

/** Why money leaves your pocket (or is borrowed): each reason with its amount. */
export function pocketItems(r: StrategyResult): PocketItem[] {
  const out: PocketItem[] = [];
  if (r.capitalGainsTaxReserve > 1) out.push({ id: 'capital_gains', label: 'מס שבח', amount: r.capitalGainsTaxReserve });
  if (r.servicesVat > 1) out.push({ id: 'services_vat', label: 'מע״מ על שירותי הבנייה', amount: r.servicesVat });
  if (r.delivery.constructionAndCompletionPaid > 1) out.push({ id: 'construction', label: 'תשלומים ליזם על בנייה / השלמה', amount: r.delivery.constructionAndCompletionPaid });
  if (r.purchaseTax > 1) out.push({ id: 'purchase_tax', label: 'מס רכישה', amount: r.purchaseTax });
  const s = r.simulation;
  if (s.taxLoanDrawn > 1)
    out.push({
      id: 'tax_loan',
      label: 'הלוואת מסים',
      amount: s.taxLoanDrawn,
      sub: `ריבית עד המסירה כ-${formatCompactCurrency(s.taxLoanInterest)} · לפירעון במסירה כ-${formatCompactCurrency(s.taxLoanAtMaturity)}`,
    });
  return out;
}

export type FlowKind = 'rights' | 'combination' | 'sold' | 'built' | 'revenue_share' | 'held' | 'bought' | 'payment' | 'result';
export interface FlowStep {
  id: string;
  kind: FlowKind;
  label: string;
  value: string;
}

const apts = (x: number) => (Math.abs(x - 1) < 1e-9 ? 'דירה אחת' : `${formatNumber(x, 2)} דירות`);

/** The route as a short sequence: your rights → where they go → what you pay → what you get. */
export function dealFlow(r: StrategyResult, R: number, combinationPct: number): FlowStep[] {
  const a = rightsAllocation(r, R);
  const steps: FlowStep[] = [{ id: 'rights', kind: 'rights', label: 'הזכויות שלכם', value: `${formatNumber(R, 2)} זכויות` }];
  if (a.bought > 1e-9) steps.push({ id: 'bought', kind: 'bought', label: 'קונים מבעלים אחרים', value: `+${formatNumber(a.bought, 2)} זכויות` });
  for (const p of a.parts) {
    if (p.rights < 1e-6) continue;
    const kind: FlowKind =
      p.kind === 'combination' ? 'combination' : p.kind === 'built' ? 'built' : p.kind === 'revenue_share' ? 'revenue_share' : p.kind === 'held' ? 'held' : 'sold';
    const value =
      kind === 'combination'
        ? `${formatNumber(p.rights, 2)} זכויות × ${formatNumber(combinationPct * 100, 1)}% = ${apts(p.rights * combinationPct)}`
        : `${formatNumber(p.rights, 2)} זכויות`;
    steps.push({ id: p.kind, kind, label: p.label, value });
  }
  const paid = r.delivery.constructionAndCompletionPaid;
  if (paid > 1) steps.push({ id: 'payment', kind: 'payment', label: 'משלמים ליזם', value: formatCompactCurrency(paid) });
  const o = outcomeOf(r);
  const parts: string[] = [];
  if (o.wholeApartments > 0) parts.push(o.wholeApartments === 1 ? 'דירה שלמה' : `${o.wholeApartments} דירות שלמות`);
  if (o.fraction > 1e-6 && o.fractionMode === 'kept') parts.push(`${formatNumber(o.fraction, 2)} מדירה`);
  if (o.settledFraction > 1e-6) parts.push(`כסף על ${formatNumber(o.settledFraction, 2)} מדירה`);
  if (!parts.length) parts.push(o.priceDependent ? 'כסף — תלוי במחיר' : 'כסף');
  steps.push({ id: 'result', kind: 'result', label: 'מה מקבלים', value: parts.join(' + ') });
  return steps;
}

export interface Rung {
  id: string;
  title: string;
  family: string;
  /** null = not known (no number can be computed). */
  required: number | null;
  reachable: boolean;
  priceDependent: boolean;
}

const routeTitle = (o: RouteOption, titleOf?: (r: StrategyResult) => string) => (titleOf ? titleOf(o.r) : o.r.id);

/** Own capital each deal family's route needs, against what you have (sorted, unknowns last). */
export function capitalLadder(routes: PriorityRoute[], capital: number | null, titleOf?: (r: StrategyResult) => string): Rung[] {
  const have = capital ?? 0;
  const rungs = routes.map((o): Rung => {
    const required =
      o.kind === 'short' ? (o.additionalCapital === null ? null : have + o.additionalCapital) : o.kind === 'none' ? null : o.r.personalCapitalRequired;
    return { id: o.r.id, title: routeTitle(o, titleOf), family: o.family, required, reachable: required !== null && required <= have + 1, priceDependent: o.kind === 'price' };
  });
  return sortRungs(rungs);
}

export interface LoanRung extends Rung {
  monthly: number | null;
}

/** The loan and monthly repayment each route needs, against the repayment you can carry. */
export function mortgageLadder(routes: PriorityRoute[], maxMonthly: number | null, titleOf?: (r: StrategyResult) => string): LoanRung[] {
  const cap = maxMonthly ?? 0;
  const rungs = routes.map((o): LoanRung => {
    const monthly = o.kind === 'none' && o.r.mortgageRequired <= 1 ? null : o.r.monthlyRepayment;
    return {
      id: o.r.id,
      title: routeTitle(o, titleOf),
      family: o.family,
      required: o.r.mortgageRequired,
      monthly,
      reachable: monthly !== null && monthly <= cap + 1,
      priceDependent: o.kind === 'price',
    };
  });
  return sortRungs(rungs) as LoanRung[];
}

function sortRungs<T extends Rung>(rungs: T[]): T[] {
  return [...rungs].sort((a, b) => (a.required === null ? 1 : b.required === null ? -1 : a.required - b.required));
}

/** The combination % at which the combination alone yields k whole apartments, inside the slider's range. */
export function combinationThresholds(R: number, range: { min: number; max: number }): { pct: number; apartments: number }[] {
  if (!(R > 0)) return [];
  const out: { pct: number; apartments: number }[] = [];
  for (let k = 1; k / R <= range.max + 1e-9; k += 1) if (k / R >= range.min - 1e-9) out.push({ pct: k / R, apartments: k });
  return out;
}

/** The lot as standard apartments by floor (an illustration), with this holding's rights highlighted. */
export function towerCells(
  lot: { floors: number; residentialArea: number; units: number },
  rights: number,
  config: ProjectConfig,
): { floors: number; perFloor: number; cells: number; highlight: number; plannedUnits: number } {
  const cells = Math.max(1, Math.round(lot.residentialArea / config.construction.apartmentSizeSqm));
  const floors = Math.max(1, lot.floors);
  return { floors, perFloor: Math.ceil(cells / floors), cells, highlight: Math.max(0, rights), plannedUnits: lot.units };
}

export type FundingOptionId = 'tax_loan' | 'bank_loan' | 'other_property' | 'deferral';
export interface FundingOption {
  id: FundingOptionId;
  label: string;
  detail: string;
  /** The financing the calculation assumed for this route. */
  assumed: boolean;
  annualRate: number | null;
}
export interface FundingNeed {
  /** Taxes you pay before delivery (today's prices as booked), by kind. */
  taxes: { levy: number; capitalGains: number; vat: number; other: number };
  total: number;
  own: number;
  /** What your own money does not cover — to borrow (taxes only; a mortgage on the new apartment cannot fund them). */
  gap: number;
  /** The loan the calculation drew for this route (principal), when known. */
  loan: number | null;
  /** No purchase price entered: the capital-gains tax is on a zero-cost scenario (lower with the real price). */
  basisUnknown: boolean;
  options: FundingOption[];
}

/**
 * Why a route needs a loan for the taxes, in numbers: the taxes due before delivery (in a gross deal the levy, the
 * capital-gains tax and the services VAT) against your own money, and every way to finance the gap — with the one
 * the calculation assumed marked. Null when the route pays no such taxes.
 */
export function fundingNeed(r: StrategyResult, result: { conditionalRecommendation: { result: StrategyResult; kind: string; method: string | null } | null; fundingAlternatives: { method: string; annualRate: number; loan: number; top: StrategyResult | null }[] }, profile: { availableCapital: number | null; acquisitionBasis?: number | null; soleHome?: boolean | null }): FundingNeed | null {
  const before = (cat: string) =>
    r.ledger.filter((e) => e.payer === 'owner' && e.direction === 'out' && !e.deferred && e.category === cat && e.month < r.plan.completionMonth).reduce((s, e) => s + e.amount, 0);
  const taxes = { levy: before('betterment_levy'), capitalGains: before('capital_gains_tax'), vat: before('services_vat'), other: before('purchase_tax') };
  const total = taxes.levy + taxes.capitalGains + taxes.vat + taxes.other;
  if (total < 1000) return null;
  const own = profile.availableCapital ?? 0;
  const c = result.conditionalRecommendation;
  const method = c && c.kind === 'funding' && c.result.id === r.id ? c.method : null;
  const alt = (m: string) => result.fundingAlternatives.find((f) => f.method === m) ?? null;
  const hasOther = profile.soleHome === false || method === 'other_property';
  const options: FundingOption[] = [
    {
      id: 'tax_loan',
      label: 'הלוואת מסים מהיזם או מהבנק המלווה',
      detail: 'מקובל בעסקאות קומבינציה; נפרעת במסירה מההון העצמי או ממשכנתא על הדירה שתקבלו',
      assumed: method === 'developer_loan',
      annualRate: alt('developer_loan')?.annualRate ?? null,
    },
    {
      id: 'bank_loan',
      label: 'הלוואה מהבנק שלכם (לכל מטרה)',
      detail: 'לפי היכולת וההכנסה שלכם — לא חושבה כאן; בדקו ריבית, תקופה ובטוחות',
      assumed: false,
      annualRate: null,
    },
    ...(hasOther
      ? [
          {
            id: 'other_property' as const,
            label: 'הלוואה בשעבוד הדירה האחרת שלכם',
            detail: 'משכנתא לכל מטרה — לפי שווי הדירה והיכולת שלכם',
            assumed: method === 'other_property',
            annualRate: alt('other_property')?.annualRate ?? null,
          },
        ]
      : []),
    {
      id: 'deferral',
      label: 'דחיית תשלום המס (סעיף 91א)',
      detail: 'בכפוף לאישור רשות המסים, עם ריבית והצמדה — לא מימון חינם',
      assumed: false,
      annualRate: null,
    },
  ];
  const loan = method ? (alt(method)?.loan ?? null) : null;
  return { taxes, total, own, gap: Math.max(0, total - own), loan, basisUnknown: typeof profile.acquisitionBasis !== 'number', options };
}

export interface GiveGet {
  /** What you put in: your land (in housing units before realisation), and money — loans and your own money (which
   * also pays the interest; `interest` is the part of it that is interest). */
  land: { areaSqm: number; units: number };
  give: { own: number; loans: number; interest: number };
  giveTotal: number;
  /** What you get back: the apartments' value, a part of an apartment, cash received. */
  get: { apartments: number; fraction: number; cash: number };
  getTotal: number;
}

/**
 * The deal as a balance: what you give (land + money) against what you get (apartments + money), in today's prices.
 * The money sides net to exactly the position at delivery. The money you put in is split into the loans you take
 * (the principal) and your own money, which also covers the interest. The same split is used everywhere.
 */
export function giveGet(r: StrategyResult, rights: number, areaSqm: number): GiveGet {
  const d = r.delivery;
  const interest = Math.max(0, d.interestToDelivery);
  const paid = Math.max(0, d.ownerCashOut + d.payablesAfterDelivery);
  const loans = Math.min(paid + interest, Math.max(0, r.mortgageRequired));
  const own = paid + interest - loans;
  const get = { apartments: Math.max(0, d.apartmentsValue), fraction: Math.max(0, d.fractionValue), cash: d.ownerCashIn + d.receivablesAfterDelivery };
  return {
    land: { areaSqm, units: rights },
    give: { own, loans, interest },
    giveTotal: paid + interest,
    get,
    getTotal: get.apartments + get.fraction + get.cash,
  };
}
