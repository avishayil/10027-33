/**
 * Predefined stress scenarios. Proposed stress assumptions — not statistical confidence intervals.
 * The commercial sliders (combination %, developer markup) keep the user's values in every scenario.
 */
import type { ProjectConfig, ScenarioId, Timeline } from '../domain/types';

export interface ScenarioParams {
  apartmentValuePerSqm: number;
  /** Realised construction overrun above the quote (adverse ₪12,650 = ₪11,000 × 1.15). */
  costOverrun: number;
  interest: number;
  /** Approval, permit lag, construction and settlement delay — explicit dependent milestones. */
  timeline: Timeline;
  developerPriceFactor: number;
  monthlyRent: number;
  /** Months from delivery until a tenant pays (iteration 9 / D2). */
  rentStartDelayMonths: number;
  levyFactor: number;
  /** Joint-ownership discount the levy assessment applies (adverse: not recognised). */
  levyJointOwnershipDiscount: number;
  annualIndexation: number;
  /** Open-market price today (pre-approval), per original m². */
  immediateSalePricePerSqm: number;
  postApprovalLandValuePerSqm: number;
}

export type ScenarioParamKey = keyof ScenarioParams;

export const SCENARIO_LABELS: Record<ScenarioId, string> = {
  favorable: 'אופטימי',
  base: 'בסיס',
  adverse: 'שמרני',
};

export const PARAM_LABELS: Record<ScenarioParamKey, string> = {
  apartmentValuePerSqm: 'שווי דירה למ״ר',
  costOverrun: 'חריגה בעלות הבנייה',
  interest: 'ריבית משכנתא',
  timeline: 'לוח זמנים (אישור, היתר, בנייה, מכירת יחידת סל)',
  developerPriceFactor: 'מחיר שהיזם ישלם על זכויות',
  monthlyRent: 'שכר דירה',
  rentStartDelayMonths: 'זמן עד שהשכירות מתחילה',
  levyFactor: 'שומת היטל ההשבחה',
  levyJointOwnershipDiscount: 'הכרה בהפחתת המושע בשומת ההיטל',
  annualIndexation: 'הצמדת עלויות בנייה',
  immediateSalePricePerSqm: 'מחיר מכירה מיידית בשוק',
  postApprovalLandValuePerSqm: 'שווי קרקע אחרי אישור (ועיכוב באישור)',
};

export function scenarioParams(config: ProjectConfig, id: ScenarioId): ScenarioParams {
  if (id === 'favorable') {
    return {
      apartmentValuePerSqm: 28000,
      costOverrun: 0,
      interest: 0.04,
      timeline: { approvalMonths: 6, permitAfterApprovalMonths: 24, constructionMonths: 24, developmentMonths: 18, settlementDelayMonths: 0 },
      developerPriceFactor: 1.1,
      monthlyRent: 6500,
      rentStartDelayMonths: 0,
      levyFactor: 0.85,
      levyJointOwnershipDiscount: config.taxation.tableJointOwnershipDiscount,
      annualIndexation: 0.01,
      // Highest reported parcel-33 deal in 10/2024–04/2026 (₪400,000 / 167 m²) — not the appraisal's allocation value.
      immediateSalePricePerSqm: 2395,
      postApprovalLandValuePerSqm: 7810,
    };
  }
  if (id === 'adverse') {
    return {
      apartmentValuePerSqm: 21000,
      costOverrun: 0.15,
      interest: config.financing.stressInterest,
      // Approval a year late, the permit a year late, a year longer construction, and the pool sale / buy-back a year
      // after delivery (a tax loan with no whole apartment to refinance on then has nothing to repay it from).
      timeline: { approvalMonths: 18, permitAfterApprovalMonths: 30, constructionMonths: 36, developmentMonths: 36, settlementDelayMonths: 12 },
      developerPriceFactor: 0.75,
      monthlyRent: 4500,
      rentStartDelayMonths: 3,
      // The levy assessment does not recognise the 20% joint-ownership discount (≈ +35% on 167 m², lot 149) — replaces
      // the earlier unexplained +25% multiplier.
      levyFactor: 1,
      levyJointOwnershipDiscount: 0,
      annualIndexation: 0.05,
      immediateSalePricePerSqm: 1647,
      postApprovalLandValuePerSqm: 5325,
    };
  }
  return {
    apartmentValuePerSqm: config.market.apartmentValuePerSqm,
    costOverrun: 0,
    interest: config.financing.nominalAnnualInterest,
    timeline: config.timeline,
    developerPriceFactor: 1,
    monthlyRent: config.market.monthlyRentPerApartment,
    rentStartDelayMonths: config.market.rentStartDelayMonths,
    levyFactor: 1,
    levyJointOwnershipDiscount: config.taxation.levyJointOwnershipDiscount,
    annualIndexation: config.construction.annualIndexation,
    immediateSalePricePerSqm: config.market.immediateLandSalePricePerSqm ?? config.market.immediateSaleReferencePerSqm,
    postApprovalLandValuePerSqm: config.market.postApprovalLandValuePerSqm,
  };
}

/** Returns a config with the given scenario parameters applied. Does not mutate. */
export function applyScenarioParams(config: ProjectConfig, p: ScenarioParams): ProjectConfig {
  return {
    ...config,
    construction: {
      ...config.construction,
      costOverrun: p.costOverrun,
      annualIndexation: p.annualIndexation,
    },
    timeline: p.timeline,
    market: {
      ...config.market,
      apartmentValuePerSqm: p.apartmentValuePerSqm,
      monthlyRentPerApartment: p.monthlyRent,
      rentStartDelayMonths: p.rentStartDelayMonths,
      immediateSaleReferencePerSqm: p.immediateSalePricePerSqm,
      postApprovalLandValuePerSqm: p.postApprovalLandValuePerSqm,
      developerRightsSaleScenario: {
        ...config.market.developerRightsSaleScenario,
        pricePerOriginalSqm: config.market.developerRightsSaleScenario.pricePerOriginalSqm * p.developerPriceFactor,
      },
    },
    taxation: {
      ...config.taxation,
      bettermentLevyFactor: config.taxation.bettermentLevyFactor * p.levyFactor,
      levyJointOwnershipDiscount: p.levyJointOwnershipDiscount,
    },
    // The tax-loan rate moves with the mortgage rate (both priced off prime).
    financing: {
      ...config.financing,
      nominalAnnualInterest: p.interest,
      taxLoan: { ...config.financing.taxLoan, annualRate: config.financing.taxLoan.annualRate + (p.interest - config.financing.nominalAnnualInterest) },
    },
  };
}

export function applyScenario(config: ProjectConfig, id: ScenarioId): ProjectConfig {
  return id === 'base' ? config : applyScenarioParams(config, scenarioParams(config, id));
}

export const SCENARIO_IDS: ScenarioId[] = ['favorable', 'base', 'adverse'];
