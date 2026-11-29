/** Plain-Hebrew explanation templates. No financial jargon where a simple word works. */
import type {
  ConditionCode,
  Feasibility,
  Goal,
  NegotiationCode,
  ReasonCode,
  StrategyResult,
  StrategyType,
} from '../domain/types';

export const GOAL_LABELS: Record<Goal, string> = {
  balanced: 'הכי משתלם, בסיכון סביר',
  maximize_apartments: 'לסיים עם דירה שלמה',
  passive_income: 'הכנסה חודשית משכירות',
  immediate_cash: 'לקבל כסף בהקדם האפשרי',
  minimize_risk: 'בלי חובות ובלי סיכון',
};

export const FEASIBILITY_LABELS: Record<Feasibility, string> = {
  estimated_feasible: 'מתאים לפי האומדן',
  conditional: 'מתאים בתנאים מסוימים',
  fragile: 'גבולי',
  infeasible: 'לא מתאים',
  unknown: 'חסר מידע',
};

export const FEASIBILITY_HINTS: Record<Feasibility, string> = {
  estimated_feasible: 'מתאים ליכולת הכלכלית שהזנתם. אומדן — לא אישור בנק או ייעוץ משפטי.',
  conditional: 'מתאים אם יתקיימו תנאים שעדיין צריך לברר (הצעת יזם, מימון וכו׳).',
  fragile: 'מתאים בתרחיש הבסיס, אבל לא עומד בתרחיש השמרני.',
  infeasible: 'חורג מהיכולת הכלכלית או ממגבלות המימון.',
  unknown: 'אי אפשר להעריך בלי מידע נוסף.',
};

import { formatCompactCurrency } from '../utils/format';

const fmtN = (n: number) => new Intl.NumberFormat('he-IL', { maximumFractionDigits: 2 }).format(n);

/** The standard apartment (4 rooms, 100 m²): smaller types are "small", the rest "big". */
const STANDARD_ROOMS = 4;
/**
 * An apartment's size as a word, never a room count: the actual size is set only in the agreement with the
 * developer. The room counts stay internal (valuation by type).
 */
export function apartmentSize(rooms: number): 'קטנה' | 'גדולה' {
  return rooms < STANDARD_ROOMS ? 'קטנה' : 'גדולה';
}
/** "דירה קטנה + דירה גדולה" — the sizes of the whole apartments, smallest first. */
export function apartmentSizes(rooms: number[]): string {
  return [...rooms].sort((a, b) => a - b).map((r) => `דירה ${apartmentSize(r)}`).join(' + ');
}

export function strategyTitle(r: StrategyResult): string {
  const k = r.candidate.targetApartments;
  const built = r.plan.apartmentsBuilt;
  const titles: Record<StrategyType, string> = {
    S01: 'מכירת כל הזכויות ליזם',
    S14: 'קומבינציה והשכרה',
    S01M: 'מכירה מיידית בשוק הפתוח',
    S02: 'קומבינציה מלאה',
    S02C: 'קומבינציה מלאה ופיצוי כספי על חלק הדירה',
    S02P: 'קומבינציה מלאה וצירוף חלק הדירה ליחידת סל',
    S13: r.candidate.legs.some((l) => l.kind === 'apartment_mix')
      ? `קומבינציה ו-${r.plan.apartmentRooms.length} דירות שלמות (${apartmentSizes(r.plan.apartmentRooms)})`
      : `קומבינציה ודירה ${apartmentSize(r.plan.apartmentRooms[r.plan.apartmentRooms.length - 1] ?? STANDARD_ROOMS)} שלמה`,
    S11: `קומבינציה על חלק מהזכויות ושירותי בנייה על השאר — ${k === 1 ? 'דירה שלמה' : `${k} דירות שלמות`}`,
    S03: `שירותי בנייה ל-${built} דירות ומכירת היתרה`,
    S04: 'עסקת תמורות (חלק מהכנסות המכירה)',
    S05: `מכירה חלקית ושירותי בנייה ${built === 1 ? 'לדירה אחת' : `ל-${built} דירות`}`,
    S06: `קומבינציה והשלמה בתשלום ${k === 1 ? 'לדירה שלמה' : `ל-${k} דירות שלמות`}`,
    S07: `בניית ${built} דירות ומכירת אחת במסירה`,
    S08: `בניית ${built === 1 ? 'דירה' : `${built} דירות`} והשכרה`,
    S09: 'להמתין לאישור התכנית ולמכור בשוק',
    S10: `רכישת זכויות משלימות ובניית ${built} דירות`,
    S15: 'מכירת הזכויות לבעלים אחרים במגרש',
    S15C: `קומבינציה ${k === 1 ? 'לדירה שלמה' : `ל-${k} דירות שלמות`} ומכירת העודף לבעלים אחרים במגרש`,
  };
  if (r.strategyType === 'S14') {
    // The underlying combination route, then renting the apartments out.
    const legs = r.candidate.legs;
    const n = r.plan.wholeApartmentsRetained;
    const base = legs.some((l) => l.kind === 'apartment_mix')
      ? `קומבינציה ו-${n} דירות שלמות (${apartmentSizes(r.plan.apartmentRooms)})`
      : legs.some((l) => l.kind === 'tier_apartment')
        ? `קומבינציה ודירה ${apartmentSize(r.plan.apartmentRooms[r.plan.apartmentRooms.length - 1] ?? STANDARD_ROOMS)} שלמה`
        : legs.some((l) => l.kind === 'completion')
          ? `קומבינציה והשלמה בתשלום ${n === 1 ? 'לדירה שלמה' : `ל-${n} דירות שלמות`}`
          : 'קומבינציה מלאה';
    return `${base}, והשכרת ${n === 1 ? 'הדירה' : 'הדירות'}`;
  }
  return titles[r.strategyType];
}

export const STRATEGY_DESCRIPTIONS: Record<StrategyType, string> = {
  S14: 'מסלול קומבינציה שמסתיים בדירות שלמות — והשכרתן. שכר הדירה (אחרי רזרבה להוצאות ולמס) עוזר בהחזר המשכנתא; את שווי הדירות זה לא משנה.',
  S01: 'מוכרים את כל הזכויות ליזם ומקבלים כסף. פשוט, בלי משכנתא — אבל בלי דירה.',
  S01M: 'מכירה היום לקונה פרטי. המחיר מבוסס על עסקאות עבר בחלקה לפני העדכון — דרושה שומה עדכנית.',
  S02: 'היזם מקבל את רוב הזכויות, בונה, ומוסר לכם חלק מהדירות. החלק שאינו דירה שלמה נשאר בעלות משותפת — בלי שכירות ובשווי מופחת.',
  S02C: 'קומבינציה רגילה, והיזם קונה מכם במסירה את החלק שאינו דירה שלמה, בכסף.',
  S13: 'קומבינציה, ובמקום חלק מדירה של 100 מ״ר — דירה שלמה בגודל אחר לפי שווי: משלמים את ההפרש אם היא גדולה יותר, או מקבלים איזון אם קטנה יותר. גדלי הדירות להמחשה בלבד — אין עדיין מלאי דירות מאושר.',
  S02P: 'קומבינציה רגילה; חלקי הדירות של כמה בעלים מאוחדים ל״יחידת סל״ שנמכרת, והתמורה מתחלקת ביניהם. דורש הסכם שיתוף.',
  S11: 'חלק מהזכויות בקומבינציה, ועל השאר משלמים ליזם רק את עלות הבנייה ורווח יזמי — כדי להגיע בדיוק לדירה שלמה בלי למכור זכויות ובלי לקנות השלמה במחיר שוק.',
  S03: 'בונים בעצמכם (דרך יזם בשירותי בנייה) את כל הדירות השלמות, ומוכרים רק את השארית.',
  S04: 'היזם בונה ומממן, ואתם מקבלים אחוז מהכנסות המכירה בסוף הפרויקט.',
  S05: 'מוכרים חלק מהזכויות ליזם, ובכסף מממנים בנייה של פחות דירות — אבל שלמות.',
  S06: 'קומבינציה רגילה, ובנוסף משלמים ליזם על החלק החסר כדי לקבל דירה שלמה.',
  S07: 'בונים כמה דירות, ובמסירה מוכרים אחת כדי להחזיר את רוב החוב.',
  S08: 'בונים, שומרים ומשכירים. שכר הדירה עוזר להחזיר את המשכנתא אחרי המסירה.',
  S09: 'לא מתחייבים עכשיו. מחכים לאישור התכנית (כחצי שנה, לפי ההערכה) ומוכרים בשוק — בסיכון שהאישור יתעכב.',
  S10: 'קונים את החלק החסר מבעלים אחרים כדי להגיע לדירה שלמה נוספת, ובונים.',
  S15: 'מוכרים את הזכויות לבעלים אחרים במגרש (שרוצים להשלים לדירה). המחיר בין בעלים לא ידוע — מוצג המחיר שתצטרכו.',
  S15C: 'נותנים ליזם בקומבינציה בדיוק את הזכויות לדירות השלמות, ומוכרים את העודף לבעלים אחרים במגרש — בלי חלק דירה.',
};

export const CONDITION_TEXT: Record<ConditionCode, string> = {
  DEVELOPER_PRICE_UNVERIFIED: 'מחיר שהיזם ישלם על הזכויות — ההנחה (₪6,900 למ״ר) אינה הצעה מאומתת.',
  PARTIAL_RIGHTS_PURCHASE: 'שהיזם מוכן לקנות רק חלק מהזכויות שלכם.',
  REVENUE_SHARE_UNVERIFIED: 'אחוז התמורות (45%) — הנחה לא מאומתת, לא הצעה קיימת.',
  COMPLETION_PRICE: 'המחיר שהיזם יגבה על השלמת החלק החסר לדירה שלמה.',
  COMPLEMENTARY_SELLER: 'שיש מוכר לזכויות המשלימות, ובאיזה מחיר.',
  LENDER_CONFIRMATION: 'שבנק יממן — כולל הכרה בזכויות בקרקע כבטוחה. מימון בנייה אינו זמין בהכרח לפני אישור התכנית.',
  MORTGAGE_CAPACITY_UNKNOWN: 'כמה תוכלו להחזיר בחודש — לא הוזן.',
  LTV_ABOVE_COMFORT: 'שיעור מימון מעל 50% — תלוי בסיווג אצל הבנק.',
  WHOLE_UNIT_ALLOCATION: 'שהזכויות יתורגמו בהסכם לדירה שלמה ומסוימת.',
  TAX_ALLOCATION:
    'שהעסקה ״נטו״: היזם מתחייב בחוזה לשלם את מס השבח (בגילום) ואת היטל ההשבחה, עם ביטחונות — החבות כלפי רשות המסים נשארת עליכם. אם לא, אפשר לבקש דחיית תשלום לפי סעיף 91א — בכפוף לאישור, עם ריבית והצמדה; לא מימון חינם.',
  CURRENT_APPRAISAL: 'שומה עדכנית לשווי הזכויות היום.',
  BRIDGE_FINANCING: 'הלוואת גישור לפני היתר הבנייה — לא מובטחת.',
  CONSTRUCTION_FINANCING: 'מימון בנייה בשלבים מבנק (ליווי) — לפי התקדמות הבנייה ובכפוף להסכם.',
  MIXED_STRUCTURE: 'שהיזם מסכים לשלב קומבינציה ושירותי בנייה באותה עסקה.',
  FRACTION_SETTLEMENT: 'שהיזם מסכים לקנות מכם את חלק הדירה, ובאיזה מחיר.',
  PLANNING_APPROVAL: 'אישור סופי של התכנית — מועד וודאות.',
  SALE_DATE_DEFERRAL:
    'דחיית יום המכירה לצורכי מס לאישור התכנית (סעיף 19(3א), עמדה 06/26) — מותנית בתנאי הסעיף ובניסוח העסקה. בלי זה המס בעסקת ברוטו/מעורבת חל כבר בחתימה.',
  COMPLETION_CLASSIFICATION:
    'סיווג ההשלמה (דירה / קרקע / שירותים) ושיעור מס הרכישה — תלוי בחוזה ובשאלה אם זו תהיה הדירה היחידה שלכם (0% עד כ-8%).',
  NET_TAX_TERMS:
    'שהיזם מתחייב בחוזה לשלם את מס השבח שלכם (בגילום), עם ביטחונות — החבות כלפי רשות המסים נשארת עליכם.',
  LEVY_TERMS: 'שהיזם נושא בהיטל ההשבחה, עם ביטחונות.',
  SECURED_LOAN_OTHER_PROPERTY:
    'הלוואה בשעבוד הדירה הקיימת שלכם (״משכנתא לכל מטרה״) למימון מס השבח וההיטל — בכפוף לאישור הבנק ולשווי הדירה. מימון בנייה רגיל לא מממן מסים.',
  TAX_LOAN:
    'הלוואת מסים מהיזם או מהבנק המלווה (מקובל בעסקאות קומבינציה) — לבדוק בחוזה את הריבית, הבטוחות ומועד הפירעון. הלוואה אינה תשלום: הקרן והריבית עליכם. במסירה היתרה נפרעת קודם מההון העצמי, ורק השאר — אם בנק יאשר — במשכנתא על הדירה.',
  TAX_LOAN_REFINANCE:
    'שבנק יתחייב מראש למשכנתא על הדירה במסירה — כדי לפרוע את יתרת הלוואת המסים. בלי התחייבות כזו ההלוואה עלולה לעמוד לפירעון בלי מקור.',
  REPAID_FROM_POOL_SALE:
    'שהחלק שנמכר (יחידת סל / פיצוי מהיזם) אכן יימכר וישולם במסירה — ממנו נפרעת הלוואת המסים. אם המכירה מתעכבת, אין דירה שלמה למחזר עליה את ההלוואה: צריך מראש הסכמה להארכת ההלוואה עד המכירה, או ערבות של היזם לפירעון.',
  SERVICES_CAPACITY: 'שיש מקום פנוי לשירותי בנייה במגרש — היזם צפוי להקצות רק 20%–30% מהדירות, וייתכן שיהיו יותר מבקשים ממקומות.',
};

export const REASON_TEXT: Record<ReasonCode, string> = {
  NO_BORROWING_CAPACITY: 'דורש משכנתא, וציינתם שלא תיקחו משכנתא.',
  REPAYMENT_EXCEEDED: 'ההחזר החודשי הנדרש גבוה ממה שציינתם שתוכלו לשלם.',
  LTV_EXCEEDED: 'המימון הנדרש גבוה ממגבלות בנק ישראל לשווי הנכס (75% לדירה יחידה, 70% לחליפית, 50% לנוספת או להלוואה לכל מטרה).',
  TAX_LOAN_EXTENSION_NEEDED:
    'הלוואת המסים עומדת לפירעון במסירה, ואין מספיק הון עצמי או מימון מחדש על הדירה (עד 50% משוויה) לפרוע את כולה. צריך מראש הסכמה להארכת ההלוואה (למשל עד מכירת יחידת הסל) או ערבות של היזם.',
  CAPITAL_UNKNOWN: 'צריך לדעת כמה הון עצמי יש לכם.',
  IMMEDIATE_PRICE_UNKNOWN: 'אין שומה עדכנית לשווי הקרקע היום.',
  FRACTIONAL_UNIT: 'מתקבל חלק מדירה (בעלות משותפת), לא דירה שלמה.',
  ADVERSE_FAILS: 'בתרחיש השמרני המסלול חורג מהיכולת הכלכלית.',
  NO_DEBT: 'ללא משכנתא.',
  USES_MORTGAGE: 'נדרשת משכנתא.',
  RENT_SUPPORTS_REPAYMENT: 'שכר הדירה מסייע בהחזר המשכנתא אחרי המסירה.',
  COMBINATION_BELOW_WHOLE_UNIT: 'באחוז הקומבינציה הנוכחי לא מגיעים לדירה שלמה.',
  NOT_ENOUGH_RIGHTS: 'הזכויות שלכם קטנות מדירה אחת.',
  DEVELOPER_POLICY_WHOLE_FROM_COMBINATION:
    'מחוץ למדיניות המשוערת — ניתן לבדוק במשא ומתן: הקומבינציה (לפי שיעור הייחוס של הפרויקט) כבר נותנת לכם דירה שלמה, ולכן צפוי שיוצע לכם קומבינציה מלאה ולא שירותי בנייה.',
  DEVELOPER_POLICY_PER_OWNER_CAP:
    'מחוץ למדיניות המשוערת — ניתן לבדוק במשא ומתן: צפוי שהיזם יגביל שירותי בנייה לדירה אחת לבעל זכויות (המקומות במגרש מוגבלים).',
  UNFUNDED_OBLIGATION: 'יש תשלומים שבנק לא מממן (מסים, היטל, עלויות) ואין מספיק הון עצמי לכסות אותם במועד.',
  FRACTION_UNRESOLVED: 'חלק הדירה שנשאר לא מוסדר — אין ממנו הכנסה.',
};

export const NEGOTIATION_LABELS: Record<NegotiationCode, string> = {
  MIN_SURPLUS_PRICE: 'מחיר מינימלי לזכויות העודפות',
  MAX_CONSTRUCTION_COST: 'עלות בנייה מקסימלית לדירה (כולל מע״מ ורווח יזמי)',
  MAX_DEVELOPER_MARKUP: 'רווח יזמי מקסימלי',
  MIN_COMBINATION_PCT: 'אחוז קומבינציה מינימלי לדירה שלמה נוספת',
  MAX_COMPLETION_PAYMENT: 'תשלום השלמה מקסימלי',
  REQUIRED_ADDITIONAL_CAPITAL: 'הון עצמי נוסף שנדרש',
  MAX_SUSTAINABLE_MORTGAGE: 'משכנתא מקסימלית לפי יכולת ההחזר',
  LATEST_SURPLUS_PAYMENT: 'המועד המאוחר ביותר לתשלום היזם על הזכויות',
  BREAKEVEN_SURPLUS_PRICE: 'מחיר איזון כלכלי מול המסלול המשתלם ללא מכירה',
  CONSERVATIVE_SURPLUS_PRICE: 'מחיר מומלץ למשא ומתן (עדיף גם בתרחיש השמרני)',
  IMMEDIATE_SALE_MIN_PRICE: 'מחיר מינימלי למכירה היום כדי שתשתלם',
  MAX_COMBINATION_AT_TARGET_MARGIN: 'אחוז קומבינציה מקסימלי שמשאיר ליזם רווח סביר',
  DEVELOPER_RESIDUAL_LAND_PRICE: 'מחיר קרקע מקסימלי שמשאיר ליזם רווח סביר',
  COMBINATION_CONSISTENT_PRICE: 'מחיר במזומן ששקול להצעת הקומבינציה מבחינת היזם',
  NEGOTIATION_RANGE: 'טווח משא ומתן: המינימום שלכם מול המקסימום הסביר של היזם',
};

export const AFFORDABILITY_LABELS = {
  fits: 'מתאים',
  fits_with_financing: 'מתאים עם מימון',
  does_not_fit: 'לא מתאים',
  unknown: 'חסר מידע',
} as const;

export const RESILIENCE_LABELS = { robust: 'עומד בתרחיש שמרני', fragile: 'נכשל בתרחיש שמרני' } as const;

export const COMMERCIAL_LABELS = {
  not_required: 'לא תלוי ביזם',
  unverified: 'טרם אומת',
  questionable: 'מוטל בספק',
  negotiable: 'מחוץ למדיניות המשוערת',
} as const;

/** Personalised "why" bullets for a strategy. */
export function explainWhy(r: StrategyResult, goal: Goal, ranked: StrategyResult[]): string[] {
  const out: string[] = [];
  const m = r.metrics;
  const best = (f: (x: StrategyResult) => number) => ranked.every((o) => f(r) >= f(o) - 1e-6);
  if (best((x) => x.metrics.valueCreated)) out.push('הערך הכלכלי הגבוה ביותר מבין המסלולים שמתאימים לכם.');
  if (m.wholeApartments > 0) out.push(`נשארות לכם ${m.wholeApartments === 1 ? 'דירה שלמה אחת' : `${m.wholeApartments} דירות שלמות`}.`);
  if (r.assessment.commercial === 'questionable') {
    out.push('שימו לב: לפי מודל צד היזם, העסקה כמעט לא משאירה לו רווח בהנחות הנוכחיות — ייתכן שלא תוצע.');
  }
  if (r.mortgageRequired <= 1) out.push('לא נדרשת משכנתא.');
  else out.push(`נדרשת ${debtLabel(r)} של כ-${formatCompactCurrency(r.mortgageRequired)}.`);
  if (m.resilience >= 0.5) out.push('נשאר מתאים גם בתרחיש השמרני.');
  if (r.feasibility === 'fragile') out.push('שימו לב: בתרחיש השמרני המסלול חורג מהיכולת שלכם.');
  if (goal === 'passive_income' && m.sustainableMonthlyIncome > 0) {
    out.push(`הכנסה חודשית משוערת אחרי החזר המשכנתא: כ-${fmtN(Math.round(m.sustainableMonthlyIncome))} ₪.`);
  }
  if (goal === 'immediate_cash' && m.liquidity > 0) {
    out.push(`כסף נטו בתוך תקופת היעד: כ-${formatCompactCurrency(m.liquidity)}.`);
  }
  if (r.reasonCodes.includes('COMBINATION_BELOW_WHOLE_UNIT')) out.push(REASON_TEXT.COMBINATION_BELOW_WHOLE_UNIT);
  if (r.reasonCodes.includes('RENT_SUPPORTS_REPAYMENT')) out.push(REASON_TEXT.RENT_SUPPORTS_REPAYMENT);
  return out;
}

export function formatRights(n: number): string {
  return fmtN(n);
}

export type RiskLevel = 'low' | 'medium' | 'high';
export const RISK_LABELS: Record<RiskLevel, string> = { low: 'סיכון נמוך', medium: 'סיכון בינוני', high: 'סיכון גבוה' };

/**
 * One plain risk level for the summary, from three sources: needing a mortgage (+1), failing the conservative
 * scenario (+2), and developer terms in doubt (+1). 0 → low, 1–2 → medium, 3+ → high. An unknown price is not a
 * risk score here — it is stated on the card as "depends on a price".
 */
/** True when the only borrowing is a tax loan repaid in full at delivery (no mortgage payments). */
export function onlyTaxLoan(r: StrategyResult): boolean {
  const s = r.simulation;
  return s.taxLoanDrawn > 1 && s.drawsByStage.bridge + s.drawsByStage.construction <= 1 && s.postCompletionMonthly <= 1;
}

/** "משכנתא", or "הלוואת מסים" when that is all the route borrows. */
export function debtLabel(r: StrategyResult): string {
  return onlyTaxLoan(r) ? 'הלוואת מסים' : 'משכנתא';
}

export type RiskFactorId = 'mortgage' | 'approval' | 'scenario' | 'developer';

/** Below this, money at stake if the plan is never approved is not a risk factor (a few thousand shekels is noise). */
export const MATERIAL_EXPOSURE = 20_000;

/** What could be lost if the plan is never approved, by kind (each above ₪1,000). */
export function noApprovalParts(n: StrategyResult['noApproval']): { label: string; amount: number }[] {
  return [
    { label: 'מקדמות ליזם (חוזרות רק בערבות או בסעיף החזר)', amount: n.refundableAdvances },
    { label: 'מסים ששולמו (החזר רק בבקשה)', amount: n.taxesPaid },
    { label: 'הוצאות שלא חוזרות (ריבית, מס רכישה, עלויות)', amount: n.realExpenses },
  ].filter((x) => x.amount > 1000);
}

/** The largest part, in a few words, for the risk line. */
function noApprovalMain(n: StrategyResult['noApproval']): string | null {
  const short: Record<string, string> = {
    'מקדמות ליזם (חוזרות רק בערבות או בסעיף החזר)': 'תשלומים ליזם',
    'מסים ששולמו (החזר רק בבקשה)': 'מסים ששילמתם',
    'הוצאות שלא חוזרות (ריבית, מס רכישה, עלויות)': 'ריבית ועלויות',
  };
  const top = noApprovalParts(n).sort((a, b) => b.amount - a.amount)[0];
  return top ? short[top.label] : null;
}
export interface RiskFactor {
  id: RiskFactorId;
  on: boolean;
  points: number;
  /** Shown when the factor applies (the risk reason). */
  text: string;
  /** Shown when it does not. */
  offText: string;
}

/** The four risk sources behind the risk level, each on or off (an ordinal score, not a probability). */
export function riskFactors(r: StrategyResult): RiskFactor[] {
  const loan = onlyTaxLoan(r);
  return [
    {
      id: 'mortgage',
      on: r.mortgageRequired > 1,
      points: 1,
      text: loan ? 'צריך הלוואה לתשלום המסים (מחזירים כשהדירה מוכנה)' : 'צריך משכנתא',
      offText: 'לא צריך הלוואה',
    },
    {
      id: 'approval',
      on: r.noApproval.unprotected > MATERIAL_EXPOSURE,
      points: 1,
      text: `אם התכנית לא תאושר: הקרקע נשארת שלכם, אבל עד כ-${formatCompactCurrency(r.noApproval.unprotected)} שתשלמו עד אז עלולים לא לחזור${
        noApprovalMain(r.noApproval) ? ` (בעיקר ${noApprovalMain(r.noApproval)})` : ''
      } — אלא אם החוזה מבטיח החזר`,
      offText: 'אם התכנית לא תאושר — הקרקע נשארת שלכם וכמעט לא תפסידו כסף',
    },
    {
      id: 'scenario',
      on: r.assessment.resilience === 'fragile',
      points: 2,
      text: 'אם המחירים ירדו, הריבית תעלה או יהיה עיכוב — זה כבר לא יתאים לכם',
      offText: 'מחזיק מעמד גם אם המחירים ירדו, הריבית תעלה או יהיה עיכוב',
    },
    {
      id: 'developer',
      on: r.assessment.commercial === 'questionable',
      points: 1,
      text: 'ייתכן שהיזם לא יסכים לתנאים האלה',
      offText: 'תנאים שהיזם צפוי להסכים להם',
    },
  ];
}

export function riskLevel(r: StrategyResult): { level: RiskLevel; reasons: string[]; points: number } {
  const f = riskFactors(r).filter((x) => x.on);
  const points = f.reduce((s, x) => s + x.points, 0);
  return { level: points === 0 ? 'low' : points <= 2 ? 'medium' : 'high', reasons: f.map((x) => x.text), points };
}

const n2 = (x: number) => new Intl.NumberFormat('he-IL', { maximumFractionDigits: 2 }).format(x);
const apts = (x: number) => (Math.abs(x - 1) < 1e-9 ? 'דירה אחת' : `${n2(x)} דירות`);

/** Two or three lines that say what actually happens in this route, with the owner's own numbers. */
export function plainExplanation(r: StrategyResult, R: number, combinationPct: number): string {
  const p = r.plan;
  const fromComb = p.rightsInCombination * combinationPct;
  const whole = Math.floor(fromComb + 1e-6);
  const frac = Math.max(0, fromComb - whole);
  const k = r.candidate.targetApartments;
  const built = p.apartmentsBuilt;
  const combLine = `אתם נותנים ליזם את הקרקע, והוא בונה ומחזיר לכם ${n2(combinationPct * 100)}% מהזכויות כדירות — ${apts(fromComb)}`;
  switch (r.strategyType) {
    case 'S01':
      return `מוכרים ליזם את כל הזכויות (${n2(R)} יחידות דיור) ומקבלים כסף. פשוט, בלי משכנתא — אבל בלי דירה, וכמה תקבלו תלוי במחיר שהיזם יציע.`;
    case 'S01M':
      return `מוכרים את הקרקע כבר היום לקונה פרטי. כסף מהר ובלי משכנתא — אבל המחיר לא ידוע, וצריך שמאי שיעריך אותו.`;
    case 'S09':
      return `לא חותמים עכשיו. מחכים שהתכנית תאושר (בערך חצי שנה) ואז מוכרים — אולי במחיר גבוה יותר, אבל אם יש עיכוב, מחכים יותר.`;
    case 'S04':
      return `היזם בונה ומוכר את כל הדירות, ואתם מקבלים אחוז מהכסף בסוף. אין דירה — רק כסף, וכמה תלוי במחירי המכירה.`;
    case 'S02':
      return `${combLine}.${frac > 0 ? ` ${whole > 0 ? `${apts(whole)} שלמה, ועוד ` : ''}${n2(frac)} מדירה — חלק בדירה משותפת, שקשה למכור ואי אפשר להשכיר.` : ''}`;
    case 'S02C':
      return `${combLine}. את החלק שלא מגיע לדירה שלמה (${n2(frac)}) היזם קונה מכם בכסף כשהבניין מוכן.`;
    case 'S02P':
      return `${combLine}. את החלק שלא מגיע לדירה שלמה (${n2(frac)}) מחברים לחלקים של שכנים לדירה אחת שנמכרת, והכסף מתחלק ביניכם.`;
    case 'S06':
      return `${combLine}. כדי להגיע ל${k === 1 ? 'דירה שלמה' : `${k} דירות שלמות`} משלמים ליזם על החלק החסר (${n2(Math.max(0, k - fromComb))} דירה).`;
    case 'S11':
      return `חלק מהקרקע נותנים ליזם תמורת דירות, ועל השאר משלמים לו רק על הבנייה. כך מגיעים ל${k === 1 ? 'דירה שלמה' : `${k} דירות שלמות`} — זול יותר מלקנות את החלק החסר.`;
    case 'S05':
      return `מוכרים ליזם חלק מהזכויות, ובכסף משלמים לו שיבנה לכם ${apts(built)} על שאר הקרקע. כמה תקבלו על החלק שנמכר — עוד לא ידוע.`;
    case 'S03':
      return `משלמים ליזם שיבנה לכם ${apts(built)} על הקרקע שלכם${p.rightsSold > 1e-6 ? `, ואת מה שנשאר מוכרים לו` : ''}.`;
    case 'S07':
      return `משלמים ליזם שיבנה לכם ${apts(built)}, וכשהן מוכנות מוכרים אחת כדי להחזיר את רוב ההלוואה.`;
    case 'S08':
      return `משלמים ליזם שיבנה לכם ${apts(built)}, ומשכירים. שכר הדירה עוזר להחזיר את המשכנתא.`;
    case 'S10':
      return `קונים משכנים את החלק החסר, ומשלמים ליזם שיבנה לכם ${apts(built)}.`;
    case 'S15C':
      return `נותנים ליזם בדיוק את מה שצריך ל${apts(r.metrics.wholeApartments)} שלמה, ואת השאר מוכרים לשכנים במגרש.`;
    default:
      return STRATEGY_DESCRIPTIONS[r.strategyType];
  }
}
