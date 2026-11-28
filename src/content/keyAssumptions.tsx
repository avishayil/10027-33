/**
 * The assumptions that move the result most, as data: a big figure and a short label for the board, the full sentence
 * for "show the full explanation", and the evidence status (official table / reported / assumption / unverified /
 * status). Read from the configuration, so the figures follow it.
 */
import type { ReactNode } from 'react';
import { PROJECT_CONFIG } from '../data/config';
import { calculateRights } from '../domain/rights';
import { formatCurrency, formatNumber } from '../utils/format';

export type Evidence = 'official' | 'reported' | 'assumption' | 'unverified' | 'status';
export const EVIDENCE_LABELS: Record<Evidence, string> = {
  official: 'טבלה רשמית / חוק',
  reported: 'מדווח',
  assumption: 'הנחה',
  unverified: 'לא מאומת',
  status: 'סטטוס',
};

export type AssumptionId = 'entitlement' | 'apartment' | 'construction' | 'developer_price' | 'taxes' | 'tax_pct' | 'mortgage' | 'services_cap' | 'status';

export interface KeyAssumption {
  id: AssumptionId;
  figure: string;
  label: string;
  full: ReactNode;
  evidence: Evidence;
}

/** The board's figures; the entitlement tile is for the household's own lot and area when known. */
export function keyAssumptions(holding?: { areaSqm: number | null; lotId: string | null }): KeyAssumption[] {
  const m = PROJECT_CONFIG.market;
  const lot = holding?.lotId || PROJECT_CONFIG.rights.defaultLotId;
  const r167 = calculateRights(167, PROJECT_CONFIG, lot).apartmentEquivalents;
  const area = holding?.areaSqm && holding.areaSqm > 0 ? holding.areaSqm : null;
  const mine = area !== null ? calculateRights(area, PROJECT_CONFIG, lot).apartmentEquivalents : null;
  const lotWord = holding?.lotId ? `מגרש ${lot}` : `מגרש ${lot} — ברירת מחדל`;
  return [
    {
      id: 'entitlement',
      figure: formatNumber(mine ?? r167, 2),
      label:
        mine !== null
          ? `יחידות דיור לפני מימוש שלכם: ${formatNumber(area!, area! % 1 === 0 ? 0 : 1)} מ״ר ב${lotWord} (כל 167 מ״ר ≈ ${formatNumber(r167, 2)})`
          : `יחידות דיור לפני מימוש לכל 167 מ״ר (${lotWord})`,
      full: (
        <>
          הזכאות שלכם לפי <strong>חלקכם בטבלת ההקצאה</strong> ב{lotWord}: כל 167 מ״ר ≈ <strong>{formatNumber(r167, 2)} יחידות דיור לפני מימוש</strong> (שוות-ערך
          לדירת 100 מ״ר){mine !== null && <> — לכם {formatNumber(mine, 2)}</>}. זכויות, לא דירות בפועל
        </>
      ),
      evidence: 'official',
    },
    {
      id: 'apartment',
      figure: formatCurrency(m.apartmentValuePerSqm),
      label: 'למ״ר דירה חדשה בחדרה',
      full: (
        <>
          שווי דירה חדשה בחדרה: <strong>{formatCurrency(m.apartmentValuePerSqm)} למ״ר</strong> (דירה של 100 מ״ר)
        </>
      ),
      evidence: 'reported',
    },
    {
      id: 'construction',
      figure: formatCurrency(PROJECT_CONFIG.construction.costPerSqm),
      label: 'למ״ר בנייה, לפני מע״מ ורווח יזמי',
      full: (
        <>
          עלות בנייה: <strong>{formatCurrency(PROJECT_CONFIG.construction.costPerSqm)} למ״ר</strong> לפני מע״מ ורווח יזמי
        </>
      ),
      evidence: 'assumption',
    },
    {
      id: 'developer_price',
      figure: formatCurrency(m.developerRightsSaleScenario.pricePerOriginalSqm),
      label: 'למ״ר קרקע — מחיר שיזם ישלם, תרחיש',
      full: (
        <>
          מחיר שיזם ישלם על זכויות: <strong>{formatCurrency(m.developerRightsSaleScenario.pricePerOriginalSqm)} למ״ר</strong> — תרחיש, לא הצעה קיימת
        </>
      ),
      evidence: 'unverified',
    },
    {
      id: 'taxes',
      figure: '50% · 25%',
      label: 'היטל השבחה מעליית השווי · רזרבת מס שבח מהרווח',
      full: (
        <>
          היטל השבחה: <strong>50%</strong> מעליית השווי בטבלת האיזון; מס שבח: רזרבה של <strong>25% מהרווח</strong>
        </>
      ),
      evidence: 'official',
    },
    {
      id: 'tax_pct',
      figure: 'עסקת ברוטו',
      label: 'כל המסים עליכם — יזם שמשלם מסים מציע אחוז נמוך יותר',
      full: (
        <>
          ההנחה הבסיסית היא <strong>עסקת ברוטו</strong>: היטל ההשבחה, מס השבח והמע״מ על שירותי הבנייה עליכם (אפשר לממן אותם בהלוואת מסים מהיזם
          או מהבנק). יזם שמשלם את המסים שלכם מגלם אותם ב<strong>אחוז קומבינציה נמוך יותר</strong> — את זה בודקים מול הצעה בפועל
        </>
      ),
      evidence: 'reported',
    },
    {
      id: 'mortgage',
      figure: `${formatNumber(PROJECT_CONFIG.financing.nominalAnnualInterest * 100, 0)}%`,
      label: `ריבית משכנתא (בתרחיש השמרני ${formatNumber(PROJECT_CONFIG.financing.stressInterest * 100, 0)}%)`,
      full: (
        <>
          ריבית משכנתא: <strong>{formatNumber(PROJECT_CONFIG.financing.nominalAnnualInterest * 100, 0)}%</strong>, ובתרחיש השמרני{' '}
          {formatNumber(PROJECT_CONFIG.financing.stressInterest * 100, 0)}%
        </>
      ),
      evidence: 'reported',
    },
    {
      id: 'services_cap',
      figure: '20%–30%',
      label: 'מהדירות לשירותי בנייה — דירה אחת לבעלים לכל היותר',
      full: (
        <>
          יזם צפוי להקצות לשירותי בנייה רק <strong>20%–30% מהדירות במגרש</strong> (כ-100 יח״ד), <strong>דירה אחת לכל היותר</strong> לבעלים — ומי
          שהקומבינציה כבר נותנת לו דירה שלמה (כ-3 זכויות ומעלה) צפוי לקבל קומבינציה מלאה
        </>
      ),
      evidence: 'assumption',
    },
    {
      id: 'status',
      figure: 'טרם אושרה',
      label: 'התכנית (עדכון 106(ב)) — הזכויות עדיין מוצעות',
      full: (
        <>
          התכנית (עדכון 106(ב)) <strong>טרם אושרה סופית</strong> — הזכויות עדיין מוצעות
        </>
      ),
      evidence: 'status',
    },
  ];
}
