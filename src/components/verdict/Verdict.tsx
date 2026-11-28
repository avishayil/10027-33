import type { ConditionCode, DecisionResult, Goal, ProjectConfig, StrategyResult, TaxArrangement } from '../../domain/types';
import { constructionQuotePerApartment } from '../../domain/construction';
import { PROJECT_CONFIG } from '../../data/config';
import {
  AFFORDABILITY_LABELS,
  COMMERCIAL_LABELS,
  RESILIENCE_LABELS,
  CONDITION_TEXT,
  FEASIBILITY_HINTS,
  FEASIBILITY_LABELS,
  REASON_TEXT,
  STRATEGY_DESCRIPTIONS,
  explainWhy,
  formatRights,
  strategyTitle,
} from '../../optimizer/explain';
import { DeliveryBridge, GoalCompare, RightsFlow, TaxesByPayer } from '../charts/outputs';
import { formatCompactCurrency, formatCurrency, formatNumber } from '../../utils/format';

const pctHalf = (x: number) => `${formatNumber(Math.round(x * 200) / 2, 1)}%`;
import { formatRate, KNOB_LABELS, maxRateText, thresholdBound } from '../comparisons/thresholds';
import { InfoTip } from '../InfoTip';
import { Bank, House, Wallet } from '../charts/icons';
import { IconStat } from '../charts/Pictogram';
import { RiskMeter } from '../charts/RiskMeter';
import { MilestoneTimeline } from '../charts/Timeline';
import { routeMilestones } from '../../optimizer/milestones';
import { OutcomePicture } from './RouteVisuals';

const AFF_CLASS = { fits: 'estimated_feasible', fits_with_financing: 'conditional', does_not_fit: 'infeasible', unknown: 'unknown' } as const;
const RES_CLASS = { robust: 'estimated_feasible', fragile: 'fragile' } as const;
const COM_CLASS = { not_required: 'estimated_feasible', unverified: 'unknown', questionable: 'fragile', negotiable: 'infeasible' } as const;

/** Three independent answers: can I fund it, does it survive bad scenarios, is the deal confirmed/plausible. */
export function AssessmentChips({ r, compact = false }: { r: StrategyResult; compact?: boolean }) {
  const a = r.assessment;
  const items = [
    { title: 'יכולת כלכלית', short: 'יכולת', value: AFFORDABILITY_LABELS[a.affordability], cls: AFF_CLASS[a.affordability] },
    { title: 'עמידות לשינויים', short: 'עמידות', value: RESILIENCE_LABELS[a.resilience], cls: RES_CLASS[a.resilience] },
    { title: 'היתכנות מול היזם', short: 'יזם', value: COMMERCIAL_LABELS[a.commercial], cls: COM_CLASS[a.commercial] },
  ];
  return (
    <div className={compact ? 'chips chips-compact' : 'chips'}>
      {items.map((i) => (
        <span key={i.title} className="chip">
          <span className={compact ? 'chip-title chip-title-short' : 'chip-title'}>{compact ? i.short : i.title}</span>
          <span className={`status status-${i.cls}`}>{i.value}</span>
        </span>
      ))}
    </div>
  );
}

export function StatusBadge({ r }: { r: StrategyResult }) {
  return (
    <InfoTip content={FEASIBILITY_HINTS[r.feasibility]} label={`הסבר: ${FEASIBILITY_LABELS[r.feasibility]}`}>
      <span className={`status status-${r.feasibility}`}>{FEASIBILITY_LABELS[r.feasibility]}</span>
    </InfoTip>
  );
}


interface Props {
  result: DecisionResult;
  goal: Goal;
  combinationPct: number;
  developerMarkup: number;
  /** The configuration the result was analysed on (milestone timing). */
  config?: ProjectConfig;
}

const ROOMS_LABEL = (rooms: number[]) => rooms.map((r) => `${r} חד׳`).join(' + ');

/** Betterment levy — always visible: total proxy, who pays it, when, and how it was estimated. */
export function LevyCard({ result, r }: { result: DecisionResult; r: StrategyResult | null }) {
  const info = result.rights;
  const total = r?.levy.total ?? info.bettermentLevy;
  const range = result.levyRangeAcrossLots;
  return (
    <div className="levy-card">
      <h3>
        היטל השבחה משוער{' '}
        <InfoTip content="אומדן לפי הפרשי השווי בטבלאות האיזון (50% מהעלייה), לא שומת היטל רשמית של הוועדה המקומית. הסכום בפועל עשוי להיות שונה. החבות החוקית היא של הבעלים גם אם היזם מתחייב לשלם." />
      </h3>
      <p className="levy-total">
        {formatCurrency(total)}
        {result.lotAssumed && range.max - range.min > 1 && (
          <span className="muted"> (בין {formatCurrency(range.min)} ל-{formatCurrency(range.max)} לפי המגרש — לא הוזן מגרש, חושב לפי 149)</span>
        )}
      </p>
      {r && (
        <dl className="levy-split">
          <div>
            <dt>אתם משלמים</dt>
            <dd>
              {formatCurrency(r.levy.owner)}
              {r.levy.ownerMonth !== null && <span className="muted"> · {r.levy.ownerMonth === 0 ? 'בחתימה' : `חודש ${r.levy.ownerMonth}`}</span>}
            </dd>
          </div>
          <div>
            <dt>היזם משלם (לפי החוזה)</dt>
            <dd>{formatCurrency(r.levy.developer)}</dd>
          </div>
          {r.levy.buyer > 0 && (
            <div>
              <dt>עובר לקונה (מכירה לפני אישור)</dt>
              <dd>{formatCurrency(r.levy.buyer)}</dd>
            </div>
          )}
          {r.levy.deferred > 0 && (
            <div>
              <dt>יחול במימוש מאוחר</dt>
              <dd>{formatCurrency(r.levy.deferred)}</dd>
            </div>
          )}
        </dl>
      )}
      {result.levyJointOwnership.withoutDiscount - result.levyJointOwnership.withDiscount > 1000 && (
        <p className="levy-range">
          טווח: {formatCurrency(result.levyJointOwnership.withDiscount)} – {formatCurrency(result.levyJointOwnership.withoutDiscount)}{' '}
          <InfoTip
            content={`השווי היוצא בטבלה כולל הפחתה של ${Math.round(result.levyJointOwnership.discount * 100)}% בגלל בעלות משותפת (מושע). אם שומת ההיטל לא תכיר בהפחתה, השווי היוצא לצורך ההיטל גבוה יותר (שווי הטבלה ÷ ${(1 - result.levyJointOwnership.discount).toFixed(1)}) — וההיטל בקצה העליון. התרחיש השמרני מניח את הקצה העליון. מידע מהבעלים, לא אומת מול השמאות.`}
          />
        </p>
      )}
      <p className="field-hint">
        חישוב: (שווי הזכויות בטבלה {formatCurrency(info.table.allocationValue)} − שווי במצב הנכנס{' '}
        {formatCurrency(info.table.incomingValue)}) × 50%. מקור: טבלאות האיזון 106(ב), 23.11.2026, מגרש {info.lotId}. החלק
        שלכם כלול בכסף מכיסכם. ההיטל מחושב מהשווי במצב הנכנס והיוצא — לא ממחיר הרכישה.
      </p>
    </div>
  );
}

interface Props {
  result: DecisionResult;
  goal: Goal;
  combinationPct: number;
  developerMarkup: number;
  /** The configuration the result was analysed on (milestone timing). */
  config?: ProjectConfig;
}

export function Verdict({ result, goal, combinationPct, developerMarkup, config }: Props) {
  const rec = result.recommendation;
  const R = result.rights.apartmentEquivalents;

  if (!rec) {
    return (
      <section className="card verdict verdict-empty" aria-labelledby="verdict-title">
        <p className="verdict-kicker">
          {formatRights(result.rights.landAreaSqm)} מ״ר · {formatRights(R)} זכויות
        </p>
        {result.conditionalRecommendation ? (
          <ConditionalDirection result={result} />
        ) : (
          <>
            <h2 id="verdict-title">אין מסלול מבוסס-ראיות שמתאים לנתונים שהזנתם — כרגע</h2>
            <p>
              כל מסלול שאפשר לחשב בלי להמציא מחירים חורג מהיכולת הכלכלית בתנאים שהנחנו. הנה מה שיכול לשנות את
              התמונה:
            </p>
          </>
        )}
        {result.nearMiss.length > 0 && (
          <div className="check-first">
            <h3>{result.conditionalRecommendation ? 'ובלי השגת התנאי — הכי קרוב להתאים' : 'הכי קרוב להתאים'}</h3>
            <ul>
              {result.nearMiss.map((n) => (
                <li key={n.result.id}>
                  <strong>{strategyTitle(n.result)}</strong> —{' '}
                  {n.additionalCapital === null
                    ? 'לא מתאים גם עם הון נוסף סביר'
                    : `חסרים כ-${formatCurrency(Math.ceil(n.additionalCapital / 1000) * 1000)} הון עצמי (או הלוואת מסים, עסקת נטו, או דחיית מס לפי סעיף 91א — בכפוף לאישור, עם ריבית והצמדה)`}
                </li>
              ))}
            </ul>
          </div>
        )}
        {(result.conditionalRecommendation?.result ?? result.nearMiss[0]?.result) && (
          <div className="verdict-visuals">
            <RightsFlow r={(result.conditionalRecommendation?.result ?? result.nearMiss[0]?.result)!} entitlement={R} />
            <DeliveryBridge r={(result.conditionalRecommendation?.result ?? result.nearMiss[0]?.result)!} />
            <TaxesByPayer r={(result.conditionalRecommendation?.result ?? result.nearMiss[0]?.result)!} />
          </div>
        )}
        {result.nearMiss.length > 1 && (
          <GoalCompare
            label="הון עצמי נוסף שחסר (פחות = קרוב יותר)"
            lowerIsBetter
            items={result.nearMiss
              .filter((n) => n.additionalCapital !== null)
              .map((n, i) => ({ id: n.result.id, title: strategyTitle(n.result), value: n.additionalCapital!, text: formatCompactCurrency(n.additionalCapital!), first: i === 0 }))}
          />
        )}
        <LevyCard result={result} r={result.conditionalRecommendation?.result ?? null} />
        <ArrangementTree result={result} />
        <p className="verdict-note">מכירה ומסלולים שתלויים במחיר שעוד לא ידוע — ראו ״מסלולים שתלויים במחיר״ למטה.</p>
      </section>
    );
  }

  const conditions = rec.requiredConditions.map((c) => CONDITION_TEXT[c]);
  const PRIORITY: ConditionCode[] = ['NET_TAX_TERMS', 'LEVY_TERMS', 'TAX_LOAN', 'SALE_DATE_DEFERRAL', 'SERVICES_CAPACITY', 'MIXED_STRUCTURE', 'COMPLETION_PRICE', 'COMPLETION_CLASSIFICATION', 'CONSTRUCTION_FINANCING', 'LENDER_CONFIRMATION'];
  const checkFirst = PRIORITY.filter((c) => rec.requiredConditions.includes(c)).slice(0, 3);
  const why = explainWhy(rec, goal, result.ranked);
  const debt = rec.mortgageRequired > 1;
  const d = rec.delivery;
  const combRights = rec.plan.rightsInCombination;
  const builds = rec.plan.apartmentsBuilt > 0;
  const ownerTax = rec.capitalGainsTaxReserve;
  const devTax = rec.ledger.filter((e) => e.payer === 'developer' && e.category === 'capital_gains_tax').reduce((s, e) => s + e.amount, 0);
  const devVat = rec.ledger.filter((e) => e.payer === 'developer' && e.category === 'services_vat').reduce((s, e) => s + e.amount, 0);
  const loan = rec.simulation.taxLoanDrawn;

  return (
    <section className="card verdict" aria-live="polite" aria-labelledby="verdict-title">
      <p className="verdict-kicker">
        המסלול המומלץ לבדיקה · {formatRights(result.rights.landAreaSqm)} מ״ר · {formatRights(R)} זכויות
      </p>
      <h2 id="verdict-title">{strategyTitle(rec)}</h2>
      <p className="verdict-desc">{STRATEGY_DESCRIPTIONS[rec.strategyType]}</p>
      <AssessmentChips r={rec} />

      {checkFirst.length > 0 && (
        <div className="check-first">
          <h3>מה כדאי לבדוק קודם</h3>
          <ol>
            {checkFirst.map((c) => (
              <li key={c}>{CONDITION_TEXT[c]}</li>
            ))}
          </ol>
        </div>
      )}

      <div className="route-grid route-grid-hero">
        <div className="route-outcome">
          <p className="route-sub">מה יהיה לכם בסוף</p>
          <OutcomePicture r={rec} big />
          <p className="route-net">
            <span>שווי הדירות (במחירי היום, תרחיש)</span>
            <strong>{d.apartmentsValue + d.fractionValue > 0 ? formatCompactCurrency(d.apartmentsValue + d.fractionValue) : '—'}</strong>
          </p>
        </div>
        <div className="route-side">
          <div className="icon-stats">
            <IconStat icon={House} tone="owner" label="דירות שלמות" value={formatNumber(rec.metrics.wholeApartments, 0)} sub={rec.plan.apartmentRooms.length > 0 ? ROOMS_LABEL(rec.plan.apartmentRooms) : undefined} />
            <IconStat icon={Wallet} tone={rec.personalCapitalRequired > 1 ? 'warn' : 'good'} label="כסף מכיסכם (בשיא)" value={rec.personalCapitalRequired > 1 ? formatCompactCurrency(rec.personalCapitalRequired) : '₪0'} />
            <IconStat icon={Bank} tone={debt ? 'developer' : 'good'} label="משכנתא בשיא" value={debt ? formatCompactCurrency(rec.mortgageRequired) : 'ללא'} sub={debt ? `${formatCurrency(rec.monthlyRepayment)} לחודש` : undefined} />
          </div>
          <RiskMeter r={rec} />
        </div>
      </div>
      {config && (
        <figure className="viz" aria-label="ציר הזמן של הכסף במסלול המומלץ">
          <figcaption className="viz-head">
            <span className="viz-title">ציר הזמן של הכסף</span>
            <span className="viz-sub">מה משלמים, מקבלים ולווים — בכל שלב (מחירי היום)</span>
          </figcaption>
          <MilestoneTimeline milestones={routeMilestones(rec, config)} apartments={rec.plan.wholeApartmentsRetained} monthlyAfter={rec.monthlyRepayment} />
        </figure>
      )}

      <LevyCard result={result} r={rec} />

      <dl className="verdict-details">
        {combRights > 0 && (
          <div>
            <dt>
              דירות מהקומבינציה ({formatRights(combRights)} זכויות × {formatRights(combinationPct * 100)}%)
            </dt>
            <dd>{formatRights(combRights * combinationPct)}</dd>
          </div>
        )}
        <div>
          <dt>מס שבח — עליכם / על היזם</dt>
          <dd>
            {formatCurrency(ownerTax)} / {formatCurrency(devTax)}
          </dd>
        </div>
        {rec.plan.combinationTaxBasis && (
          <div className="tax-basis">
            <dt>
              איך חושב מס השבח{' '}
              <InfoTip content="בקומבינציה לא מקבלים כסף על הקרקע שנמכרת ליזם — מקבלים בנייה. לכן התמורה לצורך מס שבח היא שווי שירותי הבנייה שאתם מקבלים (כולל רווח קבלני, בלי מע״מ), ולא שווי הקרקע שנמכרה. מנכים את עלות הרכישה של החלק שנמכר (מוצמדת למדד) ואת ההיטל עליו. אומדן — לא שומת מס." />
            </dt>
            <dd>
              {formatCurrency(rec.plan.combinationTaxBasis.consideration)} שווי הבנייה שמקבלים
              {' − '}
              {formatCurrency(rec.plan.combinationTaxBasis.purchaseCost)} עלות רכישה (החלק שנמכר)
              {' − '}
              {formatCurrency(rec.plan.combinationTaxBasis.deductibleLevy)} היטל (החלק שנמכר)
              {' = '}
              {formatCurrency(rec.plan.combinationTaxBasis.gain)} שבח × {Math.round(rec.plan.combinationTaxBasis.rate * 100)}%
            </dd>
          </div>
        )}
        {combRights > 0 && (
          <div>
            <dt>מע״מ על שירותי הבנייה — עליכם / על היזם</dt>
            <dd>
              {formatCurrency(rec.servicesVat)} / {formatCurrency(devVat)}
            </dd>
          </div>
        )}
        {loan > 1 && (
          <div>
            <dt>הלוואת מסים (נפרעת במסירה) · ריבית עד המסירה</dt>
            <dd>
              {formatCurrency(loan)} · {formatCurrency(rec.simulation.taxLoanInterest)}
            </dd>
          </div>
        )}
        {rec.purchaseTax > 0 && (
          <div>
            <dt>מס רכישה (עליכם)</dt>
            <dd>{formatCurrency(rec.purchaseTax)}</dd>
          </div>
        )}
        {d.constructionAndCompletionPaid > 0 && (
          <div>
            <dt>{builds ? 'תשלומי בנייה והשלמה' : 'תשלום השלמה ליזם'}</dt>
            <dd>{formatCurrency(d.constructionAndCompletionPaid)}</dd>
          </div>
        )}
        {builds && (
          <div>
            <dt>הצעת מחיר לבנייה לדירה (לפני הצמדה)</dt>
            <dd>{formatCurrency(constructionQuotePerApartment(PROJECT_CONFIG, developerMarkup))}</dd>
          </div>
        )}
        <div>
          <dt>כסף בחתימה</dt>
          <dd>{formatCurrency(rec.cashAtSigning)}</dd>
        </div>
        <div>
          <dt>
            מצב נטו במסירה (במחירי היום){' '}
            <InfoTip content="שווי הדירות שתקבלו (לפי תרחיש מחיר מבוסס עסקאות השוואה) + כסף שתקבלו − כל מה שתשלמו (מסים, היטל, בנייה, השלמה) − ריבית עד המסירה. בלי עליית מחירים ובלי תשואה. לא כסף ביד." />
          </dt>
          <dd>{formatCurrency(d.netPosition)}</dd>
        </div>
        {rec.developerLot && rec.developerLot.consideration.unallocatedValue > 1000 && (
          <div>
            <dt>
              לפי הטבלה הרשמית — לא נספר לטובתכם{' '}
              <InfoTip
                content={`היזם מוותר על ${formatRights(rec.developerLot.consideration.officialAreaSqm)} מ״ר לפי חלקכם בטבלת ההקצאה; המחשבון מזכה אתכם ב-${formatRights(rec.developerLot.consideration.standardAreaSqm)} מ״ר. ההפרש הוא מלאי שלא הוקצה לאף אחד — מוצג כאן ולא נכלל במספרים שלכם.`}
              />
            </dt>
            <dd>
              כ-{formatRights(rec.developerLot.consideration.unallocatedAreaSqm)} מ״ר · {formatCompactCurrency(rec.developerLot.consideration.unallocatedValue)}
            </dd>
          </div>
        )}
      </dl>

      <div className="verdict-visuals">
        <RightsFlow r={rec} entitlement={result.rights.apartmentEquivalents} />
        <DeliveryBridge r={rec} />
        <TaxesByPayer r={rec} />
      </div>

      <div className="verdict-cols">
        <div>
          <h3>למה כדאי לבדוק את המסלול?</h3>
          <ul>
            {why.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
        <div>
          <h3>מה צריך לברר?</h3>
          {conditions.length ? (
            <ul>
              {conditions.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          ) : (
            <p>אין תלות בתנאים חיצוניים לפי האומדן — עדיין מומלץ לאמת מול אנשי מקצוע.</p>
          )}
        </div>
      </div>
      {result.fallback && (
        <div className="fallback">
          <h3>ואם התנאים לא יתקיימו?</h3>
          <p>
            <strong>{strategyTitle(result.fallback)}</strong>
            {result.fallbackTerms && <> — בעסקת ברוטו, בכ-{pctHalf(result.fallbackTerms.combinationPct)}</>} —{' '}
            {STRATEGY_DESCRIPTIONS[result.fallback.strategyType]}
          </p>
          {result.fallbackThreshold && (
            <p className="field-hint">
              משתלם רק אם {KNOB_LABELS[result.fallbackThreshold.knob]} יהיה {thresholdBound(result.fallbackThreshold)} — המחיר בפועל
              עוד לא ידוע.
            </p>
          )}
        </div>
      )}
      <ArrangementTree result={result} />
      <p className="verdict-note">
        זהו כיוון לבדיקה, לא אישור שהעסקה אפשרית עבור משק הבית שלכם. אינו שומה, ייעוץ משפטי, מס או אישור בנק. מחירי
        הדירות הם תרחיש המבוסס על עסקאות השוואה בשמאות הפרויקט — לא מלאי או מחיר מאושר.
      </p>
    </section>
  );
}

export function Alternatives({ result }: { result: DecisionResult }) {
  if (!result.alternatives.length) return null;
  return (
    <section className="alternatives">
      <h2 className="section-title">חלופות שכדאי להכיר</h2>
      {result.recommendation && (
        <div className="card">
          <GoalCompare
            label="מצב נטו במסירה (מחירי היום)"
            sub="ההמלצה מודגשת — הדירוג שוקל גם סיכון, מימון ומה שחשוב לכם, לא רק את המספר הזה"
            items={[result.recommendation, ...result.alternatives].map((r, i) => ({ id: r.id, title: strategyTitle(r), value: r.delivery.netPosition, text: formatCompactCurrency(r.delivery.netPosition), first: i === 0 }))}
          />
        </div>
      )}
      <div className="alt-grid">
        {result.alternatives.map((r) => (
          <article key={r.id} className="card alt-card">
            <h3>{strategyTitle(r)}</h3>
            <AssessmentChips r={r} compact />
            <p>{STRATEGY_DESCRIPTIONS[r.strategyType]}</p>
            <dl className="alt-dl">
              <div>
                <dt>דירות שלמות</dt>
                <dd>{r.metrics.wholeApartments}</dd>
              </div>
              <div>
                <dt>משכנתא</dt>
                <dd>{r.mortgageRequired > 1 ? formatCurrency(r.mortgageRequired) : 'ללא'}</dd>
              </div>
              <div>
                <dt>מצב נטו במסירה (מחירי היום)</dt>
                <dd>{formatCurrency(r.delivery.netPosition)}</dd>
              </div>
            </dl>
            <RightsFlow r={r} entitlement={result.rights.apartmentEquivalents} tall={false} title="לאן הולכות הזכויות" />
            {r.reasonCodes.includes('FRACTIONAL_UNIT') && <p className="muted">{REASON_TEXT.FRACTIONAL_UNIT}</p>}
          </article>
        ))}
      </div>
    </section>
  );
}

const ARRANGEMENT_LABELS: Record<TaxArrangement, string> = {
  gross: 'עסקת ברוטו — אתם משלמים את ההיטל, את מס השבח ואת המע״מ',
  mixed: 'עסקה מעורבת — היזם משלם את ההיטל, אתם את מס השבח והמע״מ',
  net: 'עסקת נטו — היזם משלם את ההיטל, את מס השבח ואת המע״מ',
};
const ARRANGEMENT_NAME: Record<TaxArrangement, string> = { gross: 'עסקת ברוטו', mixed: 'עסקה מעורבת', net: 'עסקת נטו' };

/**
 * "If the developer pays the taxes choose X, otherwise Y" — the decision under each tax arrangement, each at the %
 * a developer would offer for it (same developer profit), with the % at which it is still worth it for you.
 */
export function ArrangementTree({ result }: { result: DecisionResult }) {
  const ids = new Set(result.arrangements.map((a) => a.recommendationId));
  const title = (id: string | null) => {
    const r = id ? result.results.find((x) => x.id === id) : null;
    return r ? strategyTitle(r) : 'אין מסלול מתאים';
  };
  return (
    <div className="arrangements">
      <h3>{ids.size > 1 ? 'ההמלצה תלויה במי שמשלם את המסים' : 'ההמלצה זהה בכל הסדרי המסים'}</h3>
      <ul>
        {result.arrangements.map((a) => (
          <li key={a.arrangement}>
            <span className="muted">
              {ARRANGEMENT_LABELS[a.arrangement]}
              {a.combinationPct !== null && <> · בכ-{pctHalf(a.combinationPct)}</>}:
            </span>{' '}
            <strong>{a.combinationPct === null ? 'אין אחוז שקול בטווח' : title(a.recommendationId)}</strong>
            {a.recommendationId && (
              <span className="muted">
                {' '}
                · {a.wholeApartments} דירות · בחתימה {formatCurrency(a.cashAtSigning)}
                {a.mortgageRequired > 1 ? ` · חוב בשיא ${formatCurrency(a.mortgageRequired)}` : ''}
              </span>
            )}
          </li>
        ))}
      </ul>
      <BreakEvens result={result} />
      <FundingTable result={result} />
      <p className="field-hint">
        יזם שלוקח על עצמו מסים מגלם אותם בתמורה: לכן כל הסדר מחושב באחוז שמשאיר ליזם אותו רווח, ולא באותו אחוז. ההמלצה
        הראשית לפי ההצעה שהזנתם. בפועל זה נקבע בחוזה — אף הסדר אינו ״ברירת המחדל של השוק״. הלוואה לתשלום המסים אינה
        תשלום שלהם: הקרן והריבית עליכם.
      </p>
    </div>
  );
}

/**
 * Funding for the owner's taxes that the household must still obtain — evaluated, never assumed: the best route with
 * it, the loan, the rate, the balance due at delivery and what the owner saves if the developer bears the interest.
 */
function FundingTable({ result }: { result: DecisionResult }) {
  const rows = result.fundingAlternatives;
  if (!rows.length) return null;
  const name = (m: string) => (m === 'other_property' ? 'הלוואה על הנכס האחר שלכם' : 'הלוואת מסים מהיזם / מהבנק המלווה');
  return (
    <div className="funding-alternatives">
      <h3>מימון המסים — אפשרויות שצריך להשיג (לא מונחות)</h3>
      <ul>
        {rows.map((f) => (
          <li key={f.method}>
            <span className="muted">{name(f.method)}:</span>{' '}
            {f.top ? (
              <>
                <strong>{strategyTitle(f.top)}</strong>
                <span className="muted">
                  {' '}
                  · הלוואה {formatCurrency(f.loan)}
                  {f.method === 'developer_loan' && (
                    <>
                      {' '}
                      ב-{formatRate(f.annualRate)} · ריבית עד המסירה {formatCurrency(f.interest)} · לפירעון במסירה {formatCurrency(f.atMaturity)}
                      {f.savingIfDeveloperPaysInterest > 1 && <> · אם היזם יישא בריבית: חיסכון {formatCurrency(f.savingIfDeveloperPaysInterest)}</>}
                      {maxRateText(f.maxRate) && <> · {maxRateText(f.maxRate)}</>}
                    </>
                  )}
                </span>
              </>
            ) : (
              <strong>גם עם המימון הזה אין מסלול מתאים</strong>
            )}
          </li>
        ))}
      </ul>
      <p className="field-hint">
        הלוואת מסים היא הלוואה ולא תשלום של המס: הקרן והריבית עליכם, בדרך כלל בשעבוד הזכויות, בכפוף לבנק המלווה ולתנאים
        המתלים. בהלוואת יזם עשוי לחול מע״מ על הריבית (כמו בעסקאות רוטשטיין). תקרה מונחת: עד 50% משווי הדירות שתקבלו.
      </p>
    </div>
  );
}

/** "A net offer is worth it for you only from X%; a developer is expected to offer about Y%." */
function BreakEvens({ result }: { result: DecisionResult }) {
  const lines = result.arrangements.filter(
    (a) => a.combinationPct !== null && a.ownerBreakEvenPct !== null && Math.abs(a.combinationPct - a.ownerBreakEvenPct) > 1e-9,
  );
  const viable = result.arrangements.filter((a) => a.viablePct !== null);
  if (!lines.length && !viable.length) return null;
  return (
    <ul className="field-hint">
      {viable.map((a) => (
        <li key={`v-${a.arrangement}`}>
          {ARRANGEMENT_NAME[a.arrangement]}: אחוז מקסימלי שמשאיר ליזם רווח של 15% במודל המגרש — כ-{pctHalf(a.viablePct!)}.
        </li>
      ))}
      {lines.map((a) => (
        <li key={a.arrangement}>
          {ARRANGEMENT_NAME[a.arrangement]} משתלמת לכם רק מ-{pctHalf(a.ownerBreakEvenPct!)} ומעלה; האחוז השקול לפי המודל
          הכלכלי (אותו רווח ליזם) הוא כ-{pctHalf(a.combinationPct!)}
          {a.combinationPct! >= a.ownerBreakEvenPct! ? ' — בערך שווה או טוב יותר לכם.' : ' — פחות טוב לכם מההצעה שהזנתם.'}
        </li>
      ))}
    </ul>
  );
}

const CONDITION_FOR: Record<TaxArrangement, string> = {
  gross: '',
  mixed: 'שהיזם נושא בהיטל ההשבחה (עסקה מעורבת)',
  net: 'שהיזם נושא בכל המסים — היטל, מס שבח ומע״מ (עסקת נטו)',
};

/** Nothing fits under the headline terms, but a route fits under other contract terms — say so plainly. */
function ConditionalDirection({ result }: { result: DecisionResult }) {
  const c = result.conditionalRecommendation!;
  const r = c.result;
  const debt = r.mortgageRequired > 1;
  const loan = result.fundingAlternatives.find((f) => f.method === c.method);
  return (
    <>
      <h2 id="verdict-title">
        {strategyTitle(r)} —{' '}
        {c.kind === 'funding' ? 'בתנאי שתממנו חלק מהמסים בהלוואה' : `בתנאי ${CONDITION_FOR[c.arrangement]}`}
      </h2>
      {c.kind === 'funding' ? (
        <p className="verdict-desc">
          בתנאי ההצעה שהזנתם אין לכם מספיק כסף פנוי לשלם את המסים במועד (הם משולמים לפני שיש דירה, ומשכנתא עליה לא מממנת אותם), והמחשבון
          לא מניח שתקבלו מימון. אם תממנו את הפער בהלוואה — הלוואת מסים מהיזם או מהבנק המלווה, הלוואה מהבנק שלכם, או בשעבוד נכס אחר אם יש —
          המסלול הזה מתאים ליכולת שלכם. בחישוב הנחנו: {c.method === 'other_property' ? 'הלוואה בשעבוד הנכס האחר' : 'הלוואת מסים מהיזם או מהבנק המלווה'}.
          {loan && c.method === 'developer_loan' && (
            <>
              {' '}
              הלוואה של כ-{formatCompactCurrency(loan.loan)} ב-{formatRate(loan.annualRate)} בשנה (פריים + 2% ומע״מ על הריבית), לפירעון
              במסירה כ-{formatCompactCurrency(loan.atMaturity)}
              {maxRateText(loan.maxRate) && <> · {maxRateText(loan.maxRate)}</>}.
            </>
          )}{' '}
          זה הדבר הראשון לבדוק מול היזם. חלופה: דחיית תשלום המס לפי סעיף 91א — בכפוף לאישור, עם ריבית והצמדה.
        </p>
      ) : (
        <p className="verdict-desc">
          בתנאי ההצעה שהזנתם אין לכם מספיק כסף פנוי לשלם את המסים במועד. אם היזם ייקח אותם על עצמו בחוזה — המסלול הזה
          מתאים ליכולת שלכם. אבל יזם שמשלם מסים מגלם אותם בתמורה: חישבנו לפי אחוז קומבינציה של כ-{pctHalf(c.combinationPct)}{' '}
          בלבד (אחוז שקול לפי המודל הכלכלי). זה הדבר הראשון לבדוק מול היזם. חלופה: דחיית תשלום המס לפי סעיף 91א — בכפוף
          לאישור, עם ריבית והצמדה.
        </p>
      )}
      <p className="verdict-desc">{STRATEGY_DESCRIPTIONS[r.strategyType]}</p>
      <div className="verdict-numbers">
        <div className="big-num">
          <strong>{r.metrics.wholeApartments}</strong>
          <span>דירות שלמות{r.plan.apartmentRooms.length > 0 && <> ({ROOMS_LABEL(r.plan.apartmentRooms)})</>}</span>
        </div>
        <div className="big-num">
          <strong>{r.personalCapitalRequired > 1 ? formatCompactCurrency(r.personalCapitalRequired) : '₪0'}</strong>
          <span>כסף מכיסכם</span>
        </div>
        <div className="big-num">
          <strong>{debt ? formatCompactCurrency(r.mortgageRequired) : 'ללא'}</strong>
          <span>משכנתא{debt ? ` · ${formatCurrency(r.monthlyRepayment)} לחודש` : ''}</span>
        </div>
      </div>
    </>
  );
}
