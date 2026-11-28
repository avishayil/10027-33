/**
 * Conservative tax reserves — never an individual assessment.
 * Capital gains are always estimated on the taxable gain, never on gross proceeds.
 */
import { cpiFactor, cpiFactorTo1993 } from '../data/cpi';
import type { ProjectConfig, RightsInfo, UserProfile } from './types';

export interface TaxReserve {
  /** Amount used by the engine. With an unknown basis this is the zero-basis scenario — a test scenario, not a legal upper bound (historical/inherited basis, surtax or business-income classification can change it). */
  used: number;
  low: number;
  high: number;
  /** How `used` was computed — for showing the calculation (consideration − purchase cost − levy = gain). */
  basis: { consideration: number; deductibleCosts: number; deductibleLevy: number; purchaseCost: number; gain: number; rate: number };
}

export function hasKnownBasis(profile: UserProfile): boolean {
  return typeof profile.acquisitionBasis === 'number' && Number.isFinite(profile.acquisitionBasis);
}

/** Levy proxy per apartment-equivalent, after the scenario factor. */
/**
 * The holding's betterment-levy proxy: rate × (outgoing value − incoming value) from the allocation table. The table's
 * outgoing value already includes a joint-ownership (מושע) discount; if the assessment does not recognise it
 * (`levyJointOwnershipDiscount` 0), the outgoing value is grossed up: table ÷ (1 − table discount) × (1 − assessed).
 */
export function assessedLevy(info: RightsInfo, config: ProjectConfig, levyDiscount = config.taxation.levyJointOwnershipDiscount): number {
  const t = config.taxation;
  const outgoing = (info.table.allocationValue * (1 - levyDiscount)) / (1 - t.tableJointOwnershipDiscount);
  return t.bettermentLevyRate * Math.max(0, outgoing - info.table.incomingValue) * t.bettermentLevyFactor;
}

export function levyPerRight(info: RightsInfo, config: ProjectConfig): number {
  if (info.apartmentEquivalents <= 0) return 0;
  return assessedLevy(info, config) / info.apartmentEquivalents;
}

/** The purchase price in today's shekels (indexed to the consumer price index) when the purchase year is known. */
export function indexedBasis(basis: number, profile: UserProfile): number {
  return typeof profile.acquisitionYear === 'number' ? basis * cpiFactor(profile.acquisitionYear) : basis;
}

/** The inflationary amount accrued before 1994 on the purchase price — taxed at 10% (after 1993 it is exempt). */
export function pre1994Inflation(basis: number, profile: UserProfile): number {
  return typeof profile.acquisitionYear === 'number' ? basis * (cpiFactorTo1993(profile.acquisitionYear) - 1) : 0;
}

export const PRE_1994_INFLATION_RATE = 0.1;

/**
 * Capital-gains reserve on disposing of `rightsPortion` apartment-equivalents of land, on the real gain:
 * gain = consideration − deductible costs − betterment levy − (purchase price share × consumer price index).
 * The inflationary amount is not taxed (before 1994 at 10%). Unknown purchase price → range: high assumes zero
 * basis, low assumes the table's incoming value. Without a purchase year the price is not indexed (a higher tax).
 */
export function capitalGainsReserve(args: {
  consideration: number;
  deductibleCosts: number;
  deductibleLevy: number;
  rightsPortion: number;
  info: RightsInfo;
  profile: UserProfile;
  config: ProjectConfig;
}): TaxReserve {
  const { consideration, deductibleCosts, deductibleLevy, rightsPortion, info, profile, config } = args;
  const rate = config.taxation.indicativeCapitalGainsRate;
  const share = info.apartmentEquivalents > 0 ? rightsPortion / info.apartmentEquivalents : 0;
  const taxFor = (basis: number, real: number, pre: number) =>
    Math.max(0, consideration - deductibleCosts - deductibleLevy - real * share) * rate + (basis > 0 ? pre * share * PRE_1994_INFLATION_RATE : 0);
  const breakdown = (purchaseCost: number) => ({
    consideration,
    deductibleCosts,
    deductibleLevy,
    purchaseCost,
    gain: Math.max(0, consideration - deductibleCosts - deductibleLevy - purchaseCost),
    rate,
  });
  if (hasKnownBasis(profile)) {
    const b = profile.acquisitionBasis as number;
    const t = taxFor(b, indexedBasis(b, profile), pre1994Inflation(b, profile));
    return { used: t, low: t, high: t, basis: breakdown(indexedBasis(b, profile) * share) };
  }
  const high = taxFor(0, 0, 0);
  const low = taxFor(info.table.incomingValue, info.table.incomingValue, 0);
  return { used: high, low, high, basis: breakdown(0) };
}

/**
 * Effective annual rate of a tax loan to the owner: prime + spread, plus VAT on the interest for a developer loan
 * (Rothstein), or 0 when the developer bears the interest under the offer.
 */
export function taxLoanRate(config: ProjectConfig): number {
  if (config.commercial.offer.developerPaysTaxLoanInterest) return 0;
  return taxLoanCostRate(config);
}

/** The loan's full cost rate (prime + spread, plus VAT on interest for a developer loan), whoever bears it. */
export function taxLoanCostRate(config: ProjectConfig): number {
  const t = config.financing.taxLoan;
  return t.annualRate * (t.vatOnInterest ? 1 + config.taxation.vatRate : 1);
}

/** Rate at which the developer bears the owner's tax-loan interest (0 unless the offer says so). */
export function taxLoanSubsidyRate(config: ProjectConfig): number {
  return config.commercial.offer.developerPaysTaxLoanInterest ? taxLoanCostRate(config) : 0;
}

/** Net monthly rent per apartment-equivalent after maintenance/vacancy and the rental-tax reserve. */
export function netMonthlyRentPerApartment(config: ProjectConfig): number {
  return (
    config.market.monthlyRentPerApartment *
    (1 - config.market.rentalExpenseReserve - config.taxation.rentalTaxReserve)
  );
}
