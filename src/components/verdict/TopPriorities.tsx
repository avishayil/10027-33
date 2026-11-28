/**
 * The default (simple) result: one route per deal family — combination, revenue share, cash, construction
 * services — ranked, with only the numbers a household needs to decide whether to look further. No route here
 * assumes a requested apartment size. Everything else lives in advanced mode.
 */
import { useState } from 'react';
import type { DecisionResult, Goal, ProjectConfig, TaxArrangement, UserProfile } from '../../domain/types';
import { fundingNeed, type FundingNeed } from '../../optimizer/visuals';
import { priorityRoutes, type RouteCondition, type RouteOption } from '../../optimizer/families';
import { goalGuidance } from '../../optimizer/guidance';
import { Bank, Coins, FAMILY_ICONS, GOAL_ICONS, Handshake, House, ListChecks, MapTrifold, Wallet } from '../charts/icons';
import { IconFacts, IconStat } from '../charts/Pictogram';
import { CaretLeft, Question, Receipt } from '@phosphor-icons/react';
import { NoFitHero, RANK_LABELS, RouteBody } from './RouteVisuals';
import { ResultsStepper } from './ResultsStepper';
import { FAMILY_SHORT, RouteCompareTable } from './RouteCompare';
import { GOAL_LABELS, formatRights, plainExplanation, strategyTitle } from '../../optimizer/explain';
import { formatCompactCurrency, formatCurrency, formatNumber } from '../../utils/format';

const formatPct = (x: number) => `${formatNumber(Math.round(x * 200) / 2, 1)}%`;
import { formatRate, KNOB_LABELS, thresholdBound } from '../comparisons/thresholds';

const CONDITION_FOR: Record<TaxArrangement, string> = {
  gross: '',
  mixed: 'בתנאי שהיזם נושא בהיטל ההשבחה',
  net: 'בתנאי שהיזם נושא בכל המסים — היטל, מס שבח ומע״מ (עסקת נטו)',
};

/**
 * The condition a direction depends on: financing to obtain (a tax loan is a loan, not a payment), or other tax terms
 * at the lower % that is equivalent for them under the economic model.
 */
export function conditionText(c: RouteCondition, need?: FundingNeed | null): string | null {
  if (c.kind === 'funding') {
    const gap = need && need.gap > 0 ? `כ-${formatCompactCurrency(need.gap)} ` : '';
    const ways = need?.options.filter((o) => o.id !== 'deferral').map((o) => o.label) ?? [];
    const how = ways.length ? ` (למשל ${ways.join(', ')})` : '';
    return `${gap ? `חסרים לכם ${gap}לתשלום המסים` : 'ההון העצמי לא מכסה את כל המסים'}, שמגיעים לפני שהדירה מוכנה. המסלול מתאים אם תקבלו עליהם הלוואה${how}. זו הלוואה — מחזירים אותה, עם ריבית.`;
  }
  const base = CONDITION_FOR[c.arrangement];
  if (!base) return null;
  return `${base}. יזם שלוקח על עצמו את המסים מגלם אותם באחוז נמוך יותר — חישבנו לפי כ-${formatPct(c.combinationPct)} (אחוז שקול לפי המודל הכלכלי).`;
}

/** A whole apartment of another size depends on the project's inventory and allocation. */
const SIZE_NOTE = 'לבדיקה מול היזם — תלוי במלאי הדירות ובהקצאה.';


function shortStatus(v: RouteOption): string | null {
  switch (v.kind) {
    case 'fits':
      return null;
    case 'price':
      return 'תלוי במחיר שעוד לא ידוע';
    case 'short':
      return v.additionalCapital === null ? 'לא מתאים ליכולת' : `חסרים כ-${formatCompactCurrency(v.additionalCapital)}`;
    case 'none':
      return v.r.assessment.commercial === 'negotiable' ? 'היזם צפוי לא להציע' : 'לא מתאים ליכולת';
  }
}


function noteFor(p: RouteOption, need?: FundingNeed | null): string | null {
  const size = p.r.strategyType === 'S13' ? SIZE_NOTE : null;
  switch (p.kind) {
    case 'fits':
      return [p.condition ? conditionText(p.condition, need) : null, size].filter(Boolean).join(' ') || null;
    case 'price': {
      const t = p.threshold;
      if (t.direction === 'min' && t.required !== null && t.required <= 0) return t.against ? 'משתלם בכל מחיר סביר' : 'תלוי במחיר שעוד לא ידוע';
      if (t.required === null) return `תלוי במחיר שעוד לא ידוע — ובהנחות שלנו לא נמצא ${KNOB_LABELS[t.knob]} סביר שבו זה משתלם לכם`;
      return `תלוי במחיר שעוד לא ידוע — משתלם רק אם ${KNOB_LABELS[t.knob]} יהיה ${thresholdBound(t)}`;
    }
    case 'short':
      return p.additionalCapital === null
        ? 'לא מתאים ליכולת שהזנתם'
        : `חסרים כ-${formatCurrency(Math.ceil(p.additionalCapital / 1000) * 1000)} הון עצמי`;
    case 'none':
      if (p.r.reasonCodes.includes('DEVELOPER_POLICY_WHOLE_FROM_COMBINATION'))
        return 'היזם צפוי לא להציע: הקומבינציה כבר נותנת לכם דירה שלמה, ולכן יציע קומבינציה מלאה. אפשרי רק במשא ומתן.';
      if (p.r.reasonCodes.includes('DEVELOPER_POLICY_PER_OWNER_CAP'))
        return 'היזם צפוי להגביל שירותי בנייה לדירה אחת לכל בעלים. אפשרי רק במשא ומתן.';
      return p.r.assessment.commercial === 'negotiable' ? 'היזם צפוי לא להציע — אפשרי רק במשא ומתן.' : 'לא מתאים ליכולת שהזנתם';
  }
}

const ARRANGEMENT_IN: Record<TaxArrangement, string> = { gross: 'בעסקת ברוטו', mixed: 'בעסקה מעורבת', net: 'בעסקת נטו' };

/** The taxes due against the money you have: the gap is what a loan has to cover. */
function TaxGap({ taxes, capital, loan, arrangement }: { taxes: number; capital: number | null; loan: number | null; arrangement: string }) {
  if (taxes < 1000) return null;
  const have = capital ?? 0;
  const max = Math.max(taxes, have, 1);
  const gap = Math.max(0, taxes - have);
  return (
    <figure className="viz tax-gap" aria-label="המסים מול הכסף שלכם">
      <figcaption className="viz-head">
        <span className="viz-title">המסים מול הכסף שלכם</span>
        <span className="viz-sub">{gap > 0 ? `הפער — כ-${formatCompactCurrency(gap)} — צריך הלוואה` : 'הכסף שלכם מכסה את המסים'}</span>
      </figcaption>
      <ul className="gap-bars">
        <li>
          <span className="gap-name">מסים עליכם {arrangement}</span>
          <span className="gap-track" aria-hidden="true">
            <span className="gap-fill gap-tax" style={{ width: `${(taxes / max) * 100}%` }} />
          </span>
          <strong>{formatCompactCurrency(taxes)}</strong>
        </li>
        <li>
          <span className="gap-name">ההון העצמי שלכם</span>
          <span className="gap-track" aria-hidden="true">
            <span className="gap-fill gap-own" style={{ width: `${(have / max) * 100}%` }} />
            {gap > 0 && <span className="gap-fill gap-loan" style={{ insetInlineStart: `${(have / max) * 100}%`, width: `${(gap / max) * 100}%` }} />}
          </span>
          <strong>{capital === null ? 'לא ידוע' : formatCompactCurrency(have)}</strong>
        </li>
      </ul>
      {gap > 0 && (
        <p className="gap-legend">
          <span className="gap-key gap-loan" aria-hidden="true" /> הפער שהלוואה צריכה לכסות{loan ? ` (הלוואת מסים כ-${formatCompactCurrency(loan)})` : ''}
        </p>
      )}
    </figure>
  );
}

/**
 * When the direction depends on terms the household must still obtain — a tax loan, or other tax terms — say what
 * to ask the developer for, with the household's own numbers and what is still unknown.
 */
function AskDeveloper({ result, availableCapital }: { result: DecisionResult; availableCapital: number | null }) {
  const c = result.conditionalRecommendation;
  if (!c) return null;
  const r = c.result;
  // The combination taxes on the owner under the offer (levy, capital gains on the services received, services VAT) —
  // not a later tax on selling the fraction.
  const ownerTaxes = r.ledger.filter((e) => e.payer === 'owner' && e.taxLoanEligible).reduce((s, e) => s + e.amount, 0);
  const loan = c.kind === 'funding' && c.method === 'developer_loan' ? result.fundingAlternatives.find((f) => f.method === 'developer_loan') : undefined;
  // A smaller whole apartment instead of selling the fraction — from the same run (same funding terms) as the
  // direction, and only when the direction leaves no whole apartment.
  const smaller = r.metrics.wholeApartments === 0 ? (loan?.smaller ?? undefined) : undefined;
  const completion = smaller?.ledger.filter((e) => e.category === 'completion_payment').reduce((s, e) => s + e.amount, 0) ?? 0;
  return (
    <section className="card ask-developer" aria-labelledby="ask-developer-title">
      <h2 id="ask-developer-title">מה כדאי לכם לבקש מהיזם?</h2>
      <p className="priority-desc">
        {c.kind === 'funding' ? (
          <>
            <strong>קומבינציה עם הסדר מימון מסים.</strong> בדקו הלוואת מסים מהיזם או מהבנק המלווה — הריבית, הבטוחות ומועד
            הפירעון — ובקשו שהיזם יישא בריבית ושהקרן תיפרע מתוך התמורה שתקבלו.
          </>
        ) : (
          <>
            <strong>{conditionText(c)}</strong>
          </>
        )}
      </p>
      <TaxGap taxes={ownerTaxes} capital={availableCapital} loan={loan?.loan ?? null} arrangement={ARRANGEMENT_IN[c.arrangement]} />
      <div className="icon-stats">
        <IconStat icon={Receipt} label="היטל השבחה משוער" value={formatCompactCurrency(r.levy.total)} />
        <IconStat icon={Receipt} tone="warn" label={`מסים עליכם ${ARRANGEMENT_IN[c.arrangement]}`} value={formatCompactCurrency(ownerTaxes)} />
        <IconStat icon={Wallet} tone="owner" label="הון עצמי זמין" value={availableCapital === null ? 'לא ידוע' : formatCompactCurrency(availableCapital)} />
        {loan && (
          <IconStat
            icon={Bank}
            tone="developer"
            label="הלוואת מסים נדרשת"
            value={formatCompactCurrency(loan.loan)}
            sub={`${formatRate(loan.annualRate)} בשנה · לפירעון במסירה ${formatCompactCurrency(loan.atMaturity)}`}
          />
        )}
      </div>
      <IconFacts
        title="מה לבקש"
        items={[
          ...(c.kind === 'funding'
            ? [
                { id: 'loan', icon: Bank, label: 'הלוואת מסים מהיזם או מהבנק המלווה — ריבית, בטוחות ומועד פירעון' },
                { id: 'interest', icon: Handshake, label: 'שהיזם יישא בריבית', value: loan && loan.savingIfDeveloperPaysInterest > 1 ? `חיסכון כ-${formatCompactCurrency(loan.savingIfDeveloperPaysInterest)}` : undefined },
                { id: 'repay', icon: Coins, label: 'שהקרן תיפרע מתוך התמורה שתקבלו במסירה' },
              ]
            : [{ id: 'terms', icon: Handshake, label: conditionText(c) ?? 'תנאי המסים' }]),
          ...(smaller && completion > 1
            ? [{ id: 'smaller', icon: House, label: `לבדוק גם דירת 3 חדרים: השלמה של כ-${formatCompactCurrency(completion)} במקום למכור את החלק`, sub: SIZE_NOTE }]
            : []),
        ]}
      />
      <div className="unknown-chips">
        <span className="unknown-title">מה עדיין לא ידוע</span>
        {['הצעת הקומבינציה בפועל', 'שומת ההיטל', 'זמינות הלוואת המסים ותנאיה', 'מנגנון חלוקת הדירות'].map((x) => (
          <span key={x} className="unknown-chip">
            <Question size={16} weight="bold" aria-hidden="true" />
            {x}
          </span>
        ))}
      </div>
    </section>
  );
}

/**
 * A sale as a possible direction: the price to ask for — a target computed from the household's own alternatives,
 * not a valuation — with what it is compared against and the assumptions behind it.
 */
function SaleTarget({ result, sale, basisKnown }: { result: DecisionResult; sale: DecisionResult['priceConditional'][number]; basisKnown: boolean }) {
  const t = sale.threshold;
  const total = Math.ceil((t.required! * result.rights.landAreaSqm) / 1000) * 1000;
  const c = result.conditionalRecommendation;
  const against = t.against ? (result.results.find((r) => r.id === t.against) ?? (c?.result.id === t.against ? c.result : undefined)) : undefined;
  const needsLoan = c && c.result.id === t.against && c.kind === 'funding';
  const when = sale.result.strategyType === 'S01M' ? 'היום (מכירה בשוק הפתוח)' : 'במועד אישור התכנית (מכירה ליזם, בהסכם מותנה)';
  return (
    <div className="card priority-note sale-target">
      <p className="priority-rank">מחיר מכירה שכדאי לבדוק לפי ההעדפות שלכם</p>
      <div className="icon-stats">
        <IconStat icon={Coins} tone="good" label="מחיר יעד לכל הזכויות" value={formatCurrency(total)} sub={`כ-${formatCurrency(t.required!)} למ״ר קרקע מקורי`} />
        <IconStat icon={Wallet} tone="owner" label="מתי מקבלים את הכסף" value={sale.result.strategyType === 'S01M' ? 'היום' : 'באישור התכנית'} />
      </div>
      <p className="field-hint">
        מכירה עשויה להיות הכיוון המתאים לכם. זהו מחיר יעד המחושב לפי החלופות הכלכליות שלכם — לא שומת שווי הקרקע ולא מחיר של
        עסקה שהתקבלה בפועל. הושווה מול: {against ? strategyTitle(against) : 'החלופה הטובה ביותר שחושבה'}
        {needsLoan ? ' (שמצריכה הלוואת מסים)' : ''}. מס שבח לפי {basisKnown ? 'עלות הרכישה שהזנתם' : 'תרחיש של עלות רכישה אפס (לא חישוב מס)'}; בקומבינציה התמורה למס היא שווי הבנייה שמקבלים, לא שווי הקרקע. מועד
        התשלום: {when}.
      </p>
    </div>
  );
}

export function TopPriorities({
  result,
  goal,
  combinationPct,
  availableCapital = null,
  basisKnown = false,
  config,
  profile,
  showAll = false,
}: {
  result: DecisionResult;
  goal: Goal;
  combinationPct: number;
  availableCapital?: number | null;
  /** The household entered its acquisition cost (the capital-gains estimate uses it). */
  basisKnown?: boolean;
  /** The configuration the result was analysed on (milestone timing). */
  config: ProjectConfig;
  /** The analysed profile (own money, purchase price, other property) — for the funding explanation. */
  profile?: UserProfile;
  /** The advanced view: adds the "all options" step (comparison table, every option, what to ask the developer). */
  showAll?: boolean;
}) {
  // One direction and up to two materially different alternatives (V1 / spec §3): one card per deal family, three at most.
  const items = priorityRoutes(result, goal).slice(0, 3);
  const guide = goalGuidance(result, goal);
  const R = result.rights.apartmentEquivalents;
  // A household that wants no risk or cash soon: a sale may be its direction even though today's price is unknown —
  // say so, with the price it would need, rather than let a calculable development route look better by default.
  const sale = (goal === 'minimize_risk' || goal === 'immediate_cash') && result.priceConditional.find((p) => p.result.strategyType === 'S01M' || p.result.strategyType === 'S01');
  const heroItem = guide.kind !== 'no_fit' && items[0]?.kind === 'fits' ? items[0] : null;
  // The results as a short guided sequence: each option on its own (the direction first), then everything together.
  const [stage, setStage] = useState<number | 'all'>(0);
  // "All options" exists only in the advanced view; the simple view is the options one by one.
  const at: number | 'all' =
    items.length === 0 ? (showAll ? 'all' : 0) : stage === 'all' ? (showAll ? 'all' : 0) : stage < items.length ? stage : showAll ? 'all' : items.length - 1;
  // On the final screen, one option open at a time (the first by default): opening one collapses the others.
  const [openFamily, setOpenFamily] = useState<string | null>(items[0]?.family ?? null);
  const open = items.some((p) => p.family === openFamily) ? openFamily : null;
  const toggle = (f: string) => setOpenFamily((cur) => (cur === f ? null : f));
  const go = (to: number | 'all') => {
    setStage(to);
    requestAnimationFrame(() => document.getElementById('priorities-title')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };
  const reveal = (f: string) => {
    setOpenFamily(f);
    requestAnimationFrame(() => document.getElementById(`route-${f}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };
  const needOf = (p: (typeof items)[number]) =>
    p.kind === 'fits' && p.condition?.kind === 'funding' ? fundingNeed(p.r, result, { availableCapital, acquisitionBasis: profile?.acquisitionBasis ?? (basisKnown ? 0 : null), soleHome: profile?.soleHome ?? null }) : null;
  const card = (p: (typeof items)[number], mode: 'tour' | 'list') => {
    const i = items.indexOf(p);
    const need = needOf(p);
    const hero = i === 0 && p === heroItem;
    const isOpen = mode === 'tour' || open === p.family;
    const cls = `card priority-card ${hero ? 'priority-first result-hero' : ''} ${isOpen ? 'is-open' : 'is-closed'}`;
    return (
      <article key={p.family} id={`route-${p.family}`} className={cls} aria-label={`${hero ? 'הכיוון שלכם' : RANK_LABELS[i]}: ${strategyTitle(p.r)}`}>
        <RouteBody
          p={p}
          open={isOpen}
          collapsible={mode === 'list'}
          onToggle={() => toggle(p.family)}
          rank={i}
          R={R}
          combinationPct={combinationPct}
          config={config}
          note={noteFor(p, need)}
          explanation={plainExplanation(p.r, R, combinationPct)}
          hero={hero}
          statusOf={shortStatus}
          funding={need}
          monthly={profile?.maxMonthlyRepayment ?? null}
          areaSqm={result.rights.landAreaSqm}
        />
      </article>
    );
  };
  const stepLabel = (i: number) => (i === 0 ? (heroItem ? 'הכיוון שלכם' : 'הקרובה ביותר') : `אפשרות ${i + 1}`);
  return (
    <section className="priorities" aria-live="polite" aria-labelledby="priorities-title">
      <h2 id="priorities-title" className="section-title priorities-title">
        <MapTrifold size={22} weight="duotone" aria-hidden="true" />
        התוצאה שלכם · {formatRights(result.rights.landAreaSqm)} מ״ר · {formatRights(R)} זכויות
      </h2>
      <p className="goal-measure">
        <span className="goal-chip">
          {(() => {
            const G = GOAL_ICONS[goal];
            return <G size={18} weight="duotone" aria-hidden="true" />;
          })()}
          {GOAL_LABELS[goal]}
        </span>
        {guide.measure.label}
        {guide.kind === 'no_fit' ? ' (במסלול הקרוב ביותר)' : guide.kind === 'conditional' ? ' (בכיוון המותנה)' : ''}: <strong>{guide.measure.text}</strong>
      </p>
      {items.length > 0 && (
        <ResultsStepper
          steps={[
            ...items.map((p, i) => ({ key: i as number | 'all', label: stepLabel(i), sub: FAMILY_SHORT[p.family], icon: FAMILY_ICONS[p.family] })),
            ...(showAll ? [{ key: 'all' as const, label: 'כל האפשרויות', sub: 'השוואה ומה לבקש', icon: ListChecks }] : []),
          ]}
          at={at}
          onGo={go}
        />
      )}
      {guide.kind === 'no_fit' && at === 0 && <NoFitHero reasons={guide.reasons} result={result} />}
      {at !== 'all' && items.length === 0 && (
        <p className="card">אין מסלול שאפשר לחשב עם הנתונים שהזנתם. נסו לשנות את התשובות, או פתחו את התצוגה המתקדמת.</p>
      )}
      {at !== 'all' && items[at] && (
        <>
          {card(items[at], 'tour')}
          {at === 0 && sale && sale.threshold.required !== null && sale.threshold.required > 0 && <SaleTarget result={result} sale={sale} basisKnown={basisKnown} />}
          <nav className="tour-nav" aria-label="מעבר בין האפשרויות">
            {at + 1 < items.length ? (
              <button type="button" className="btn-primary btn-large" onClick={() => go(at + 1)} data-tour="tour-next">
                הבא: {stepLabel(at + 1)} — {FAMILY_SHORT[items[at + 1].family]}
                <CaretLeft size={20} weight="bold" aria-hidden="true" />
              </button>
            ) : showAll ? (
              <button type="button" className="btn-primary btn-large" onClick={() => go('all')}>
                לכל האפשרויות זו מול זו
                <CaretLeft size={20} weight="bold" aria-hidden="true" />
              </button>
            ) : null}
            {at > 0 && (
              <button type="button" className="btn-secondary" onClick={() => go(at - 1)}>
                חזרה
              </button>
            )}
            {showAll && at + 1 < items.length && (
              <button type="button" className="link-btn" onClick={() => go('all')}>
                דילוג לכל האפשרויות
              </button>
            )}
          </nav>
        </>
      )}
      {at === 'all' && (
        <>
          <RouteCompareTable items={items} goal={goal} onOpen={reveal} />
          {items.length === 0 && (
            <p className="card">אין מסלול שאפשר לחשב עם הנתונים שהזנתם. נסו לשנות את התשובות, או פתחו את התצוגה המתקדמת.</p>
          )}
          {items.length > 0 && (
            <>
              <h2 className="section-title">{heroItem ? 'כל האפשרויות — פתחו כל אחת לפרטים' : 'האפשרויות הקרובות (לא המלצה)'}</h2>
              <div className="priority-list">{items.map((p) => card(p, 'list'))}</div>
            </>
          )}
          {sale && sale.threshold.required !== null && sale.threshold.required > 0 && <SaleTarget result={result} sale={sale} basisKnown={basisKnown} />}
          <AskDeveloper result={result} availableCapital={availableCapital} />
        </>
      )}
      <p className="verdict-note">
        עסקה אחת מכל סוג; דרכים שונות לשלם על אותה דירה מוצגות יחד. בלי הנחה על גודל דירה מבוקש. כיוון לבדיקה, לא אישור — הפירוט המלא, המסים והתנאים בתצוגה
        המתקדמת.
      </p>
    </section>
  );
}
