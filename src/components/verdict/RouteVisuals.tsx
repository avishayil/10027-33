/**
 * The visual route summary (rc.4): the first option as a hero — what you end up with, the money timeline, your money,
 * loans and risk — and the other options as cards with the same parts. Every number is visible text; icons and
 * pictograms illustrate it.
 */
import { CaretDown, CheckCircle, Handshake, LockSimple, Question, XCircle } from '@phosphor-icons/react';
import { useId } from 'react';
import type { DecisionResult, ProjectConfig, StrategyResult } from '../../domain/types';
import { debtLabel, RISK_LABELS, riskLevel, strategyTitle } from '../../optimizer/explain';
import { FAMILY_LABELS, PAYMENT_METHOD, SERVICES_TYPES, type PriorityRoute, type RouteOption } from '../../optimizer/families';
import { routeMilestones } from '../../optimizer/milestones';
import { dealFlow, giveGet, outcomeOf, pocketItems, type FundingNeed, type PocketId } from '../../optimizer/visuals';
import { Term } from '../Term';
import type { TermId } from '../../content/glossary';
import { formatCompactCurrency, formatCurrency, formatNumber } from '../../utils/format';
import { RightsFlow } from '../charts/outputs';
import { Bank, Coins, FAMILY_ICONS, FLOW_ICONS, House, MapTrifold, POCKET_ICONS, Wallet } from '../charts/icons';
import { IconFacts, IconStat, StepFlow, UnitPictogram } from '../charts/Pictogram';
import { RiskMeter } from '../charts/RiskMeter';
import { MilestoneTimeline } from '../charts/Timeline';

export const RANK_LABELS = ['עדיפות ראשונה', 'עדיפות שנייה', 'עדיפות שלישית', 'עדיפות רביעית'];

/** The option's state as an icon + word (never colour alone). */
export function StatusPill({ p }: { p: RouteOption }) {
  const [cls, I, text] =
    p.kind === 'fits'
      ? p.condition
        ? (['warn', Handshake, 'מתאים בתנאי'] as const)
        : (['good', CheckCircle, 'מתאים'] as const)
      : p.kind === 'price'
        ? (['warn', Question, 'תלוי במחיר'] as const)
        : p.kind === 'short'
          ? (['bad', LockSimple, 'חסר הון'] as const)
          : (['bad', XCircle, 'לא מתאים'] as const);
  return (
    <span className={`pill pill-${cls}`}>
      <I size={16} weight="fill" aria-hidden="true" />
      {text}
    </span>
  );
}

/** What you end up with: houses for the apartments (a part-filled one for a fraction you keep), or cash. */
export function OutcomePicture({ r, big = false }: { r: StrategyResult; big?: boolean }) {
  const o = outcomeOf(r);
  const kept = o.fractionMode === 'kept' ? o.fraction : 0;
  const homes = o.wholeApartments + kept;
  const rooms = o.rooms.length ? ` (${o.rooms.map((x) => `${x} חד׳`).join(' + ')})` : '';
  const parts: string[] = [];
  if (o.wholeApartments > 0) parts.push(`${o.wholeApartments === 1 ? 'דירה שלמה' : `${o.wholeApartments} דירות שלמות`}${rooms}`);
  if (kept > 1e-6) parts.push(`${formatNumber(kept, 2)} מדירה — בעלות משותפת, לא סחיר`);
  if (o.settledFraction > 1e-6) parts.push(o.fractionMode === 'cash' ? `כסף על ${formatNumber(o.settledFraction, 2)} מדירה — היזם קונה אותה במסירה` : `כסף על ${formatNumber(o.settledFraction, 2)} מדירה — ממכירת יחידת סל`);
  if (homes < 1e-6) {
    return (
      <div className="outcome outcome-cash">
        <UnitPictogram value={1} icon={Coins} tone="third" size={big ? 56 : 40} label="כסף, בלי דירה" />
        <p className="outcome-text">
          {o.settledFraction > 1e-6
            ? `כסף על חלק הדירה (${formatNumber(o.settledFraction, 2)}) — ${o.fractionMode === 'cash' ? 'היזם קונה אותו במסירה' : 'ממכירת יחידת סל עם בעלים אחרים'}`
            : o.priceDependent
              ? 'כסף — הסכום תלוי במחיר שעוד לא ידוע'
              : 'כסף, בלי דירה'}
        </p>
      </div>
    );
  }
  return (
    <div className="outcome">
      <UnitPictogram value={homes} size={big ? 56 : 40} label={parts.join(', ')} />
      <p className="outcome-text">{parts.join(' · ')}</p>
    </div>
  );
}

/**
 * Everything you put in, as one total: your own money (הון עצמי) plus the loan you repay later — the loan is your
 * money too, paid over time — split in a bar, with how the loan is repaid.
 */
export function MoneyFromYou({ r }: { r: StrategyResult }) {
  // One split everywhere: the loans you take, and your own money (which also covers the interest).
  const g = giveGet(r, 0, 0);
  const own = g.give.own;
  const loan = g.give.loans;
  const total = g.giveTotal;
  const repay = loan > 1 ? (r.monthlyRepayment > 1 ? `${formatCurrency(r.monthlyRepayment)} לחודש` : 'נפרעת במסירה') : null;
  return (
    <div className="money-from-you">
      <span className="icon-stat-icon" aria-hidden="true">
        <Wallet size={24} weight="duotone" />
      </span>
      <div className="mfy-text">
        <span className="icon-stat-label">
          <Term id="money_from_you" />
        </span>
        <strong className="icon-stat-value">{total > 1 ? formatCompactCurrency(total) : '₪0'}</strong>
        {total > 1 && (
          <>
            <span className="mfy-bar" aria-hidden="true">
              <span className="mfy-own" style={{ width: `${(own / total) * 100}%` }} />
              <span className="mfy-loan" style={{ width: `${(loan / total) * 100}%` }} />
            </span>
            <span className="mfy-parts">
              <span>
                <span className="sw mfy-own" aria-hidden="true" />
                הון עצמי {formatCompactCurrency(own)}
                {g.give.interest >= 1000 ? ` (כולל ריבית ${formatCompactCurrency(g.give.interest)})` : ''}
              </span>
              {loan > 1 && (
                <span>
                  <span className="sw mfy-loan" aria-hidden="true" />
                  {debtLabel(r)} {formatCompactCurrency(loan)} — {repay}
                </span>
              )}
            </span>
          </>
        )}
      </div>
    </div>
  );
}

/** All the money the household puts in (the apartments are shown in the outcome picture beside it). */
function KeyStats({ r }: { r: StrategyResult }) {
  return <MoneyFromYou r={r} />;
}

const POCKET_TERM: Partial<Record<PocketId, TermId>> = { capital_gains: 'capital_gains', services_vat: 'services_vat', purchase_tax: 'purchase_tax', tax_loan: 'tax_loan', construction: 'construction_services' };

function Pocket({ r }: { r: StrategyResult }) {
  const items = pocketItems(r);
  return (
    <IconFacts
      title="על מה הכסף יוצא"
      items={items.map((x) => ({ id: x.id, icon: POCKET_ICONS[x.id], label: POCKET_TERM[x.id] ? <Term id={POCKET_TERM[x.id]!}>{x.label}</Term> : x.label, value: `כ-${formatCompactCurrency(x.amount)}`, sub: x.sub, tone: x.id === 'tax_loan' ? 'warn' : 'neutral' }))}
    />
  );
}

/** Other ways to pay for the same apartments, as mini cards. */
function Variants({ main, variants, statusOf }: { main: RouteOption; variants: RouteOption[]; statusOf: (v: RouteOption) => string | null }) {
  if (!variants.length) return null;
  return (
    <div className="variants">
      <p className="variants-title">
        דרכים אחרות להגיע לאותה דירה — כולל <Term id="construction_services" />
      </p>
      <ul>
        {variants.map((v) => {
          const r = v.r;
          const diff = r.delivery.netPosition - main.r.delivery.netPosition;
          const status = statusOf(v);
          return (
            <li key={r.id} className="variant">
              <div className="variant-head">
                <strong>
                  {SERVICES_TYPES.has(r.strategyType) && <span className="variant-kind">שירותי בנייה · </span>}
                  {PAYMENT_METHOD[r.strategyType] ?? strategyTitle(r)}
                </strong>
                <StatusPill p={v} />
              </div>
              {status && <p className="variant-note">{status}</p>}
              <div className="variant-stats">
                <IconStat icon={Wallet} tone="neutral" label="כסף מכיסכם בסך הכול" value={formatCompactCurrency(giveGet(r, 0, 0).giveTotal)} sub={giveGet(r, 0, 0).give.loans > 1 ? `מזה ${debtLabel(r)} ${formatCompactCurrency(giveGet(r, 0, 0).give.loans)} (${formatCurrency(r.monthlyRepayment)} לחודש)` : 'הכול הון עצמי'} />
                {v.kind !== 'price' && !r.priceDependency && Math.abs(diff) >= 5000 && (
                  <IconStat icon={Coins} tone={diff > 0 ? 'good' : 'bad'} label="לעומת המסלול הראשי" value={`${diff > 0 ? '▲' : '▼'} ${formatCompactCurrency(Math.abs(diff))}`} sub={diff > 0 ? 'יותר בסוף' : 'פחות בסוף'} />
                )}
              </div>
              <RiskMeter r={r} compact />
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function RouteBody({
  p,
  rank,
  R,
  combinationPct,
  config,
  note,
  explanation,
  hero = false,
  statusOf,
  open,
  onToggle,
  collapsible = true,
  funding = null,
  monthly = null,
  areaSqm = 0,
}: {
  p: PriorityRoute;
  /** The holding's area (m²) — for "what you give". */
  areaSqm?: number;
  /** Why this route needs a loan for the taxes (when it does). */
  funding?: FundingNeed | null;
  monthly?: number | null;
  open: boolean;
  onToggle: () => void;
  /** False on the guided results steps: the card is always open and its header is not a toggle. */
  collapsible?: boolean;
  rank: number;
  R: number;
  combinationPct: number;
  config: ProjectConfig;
  note: string | null;
  /** The route in one or two plain sentences (under the step flow). */
  explanation: string;
  hero?: boolean;
  statusOf: (v: RouteOption) => string | null;
}) {
  const r = p.r;
  const FamilyIcon = FAMILY_ICONS[p.family];
  const bodyId = useId();
  const o = outcomeOf(r);
  const peek = [
    o.wholeApartments > 0
      ? o.wholeApartments === 1
        ? 'דירה שלמה'
        : `${o.wholeApartments} דירות שלמות`
      : o.fraction > 1e-6 && o.fractionMode === 'kept'
        ? `${formatNumber(o.fraction, 2)} מדירה`
        : o.settledFraction > 1e-6
          ? `כסף על ${formatNumber(o.settledFraction, 2)} מדירה`
          : 'כסף, בלי דירה',
    `מכיסכם ${r.personalCapitalRequired > 1 ? formatCompactCurrency(r.personalCapitalRequired) : '₪0'}`,
    r.mortgageRequired > 1 ? `${debtLabel(r)} ${formatCompactCurrency(r.mortgageRequired)}` : 'בלי הלוואה',
    RISK_LABELS[riskLevel(r).level],
  ];
  const head = (
    <>
      <span className="route-icon" aria-hidden="true">
        <FamilyIcon size={hero ? 30 : 24} weight="duotone" />
      </span>
      <span className="route-head-text">
        <span className="priority-rank">
          {hero ? 'הכיוון שלכם · ' : ''}
          {RANK_LABELS[rank]} · {FAMILY_LABELS[p.family]}
        </span>
        <span className="route-title">{strategyTitle(r)}</span>
        {PAYMENT_METHOD[r.strategyType] && <span className="priority-method">דרך התשלום: {PAYMENT_METHOD[r.strategyType]}</span>}
        {!open && (
          <span className="route-peek">
            {peek.map((x) => (
              <span key={x}>{x}</span>
            ))}
          </span>
        )}
      </span>
      <StatusPill p={p} />
      {collapsible && (
        <span className="route-chevron" aria-hidden="true">
          <CaretDown size={20} weight="bold" />
        </span>
      )}
    </>
  );
  return (
    <>
      <h3 className="route-head-h">
        {collapsible ? (
          <button type="button" className={`route-head route-toggle ${open ? 'is-open' : ''}`} aria-expanded={open} aria-controls={bodyId} onClick={onToggle}>
            {head}
          </button>
        ) : (
          <span className="route-head route-toggle route-static">{head}</span>
        )}
      </h3>
      <div id={bodyId} className="route-body" hidden={!open}>
        {open && <RouteDetails p={p} R={R} combinationPct={combinationPct} config={config} note={note} explanation={explanation} hero={hero} statusOf={statusOf} funding={funding} monthly={monthly} areaSqm={areaSqm} />}
      </div>
    </>
  );
}

function RouteDetails({
  p,
  R,
  combinationPct,
  config,
  note,
  explanation,
  hero,
  statusOf,
  funding,
  monthly,
  areaSqm,
}: {
  p: PriorityRoute;
  areaSqm: number;
  R: number;
  combinationPct: number;
  config: ProjectConfig;
  note: string | null;
  explanation: string;
  hero: boolean;
  statusOf: (v: RouteOption) => string | null;
  funding: FundingNeed | null;
  monthly: number | null;
}) {
  const r = p.r;
  const flow = dealFlow(r, R, combinationPct);
  const ms = routeMilestones(r, config);
  return (
    <>
      {note && (
        <p className={`route-note route-note-${p.kind === 'fits' ? 'warn' : p.kind === 'price' ? 'warn' : 'bad'}`}>
          <Question size={18} weight="duotone" aria-hidden="true" />
          <span>{note}</span>
        </p>
      )}
      <div className={hero ? 'route-grid route-grid-hero' : 'route-grid'} data-tour="outcome">
        <div className="route-outcome">
          <p className="route-sub">מה יהיה לכם בסוף</p>
          <OutcomePicture r={r} big={hero} />
          {!r.priceDependency && (
            <p className="route-net">
              <span>
                <Term id="net_at_delivery" />
              </span>
              <strong>{formatCompactCurrency(r.delivery.netPosition)}</strong>
              <span className="route-net-sub">מחירי היום — לא כסף ביד</span>
            </p>
          )}
        </div>
        <div className="route-money">
          <KeyStats r={r} />
        </div>
        <div className="route-risk">
          <RiskMeter r={r} />
        </div>
      </div>
      <GiveGetCard r={r} R={R} areaSqm={areaSqm} />
      {funding && funding.gap > 0 && <FundingNeedCard need={funding} monthly={monthly} />}
      <StepFlow label="איך זה עובד" steps={flow.map((s) => ({ id: s.id, icon: FLOW_ICONS[s.kind], label: s.label, value: s.value }))} />
      <p className="route-explain">{explanation}</p>
      <figure className="viz" aria-label="ציר הזמן של הכסף" data-tour="timeline">
        <figcaption className="viz-head">
          <span className="viz-title">ציר הזמן של הכסף</span>
          <span className="viz-sub">מה משלמים, מקבלים ולווים — בכל שלב (מחירי היום)</span>
        </figcaption>
        <MilestoneTimeline milestones={ms} compact={!hero} priceDependent={!!r.priceDependency} apartments={r.plan.wholeApartmentsRetained} monthlyAfter={r.monthlyRepayment} />
      </figure>
      <Pocket r={r} />
      <RightsFlow r={r} entitlement={R} title="לאן הולכות הזכויות" />
      <Variants main={p} variants={p.variants} statusOf={statusOf} />
    </>
  );
}

/** Nothing fits: what blocks it, visually, before the closest options. */
export function NoFitHero({ reasons, result }: { reasons: string[]; result: DecisionResult }) {
  return (
    <div className="card result-hero result-hero-nofit" role="note">
      <h2 className="hero-title">
        <XCircle size={28} weight="duotone" aria-hidden="true" />
        אף מסלול לא מתאים עכשיו לנתונים שהזנתם
      </h2>
      <IconFacts title="מה חוסם" items={reasons.map((x, i) => ({ id: String(i), icon: LockSimple, label: x, tone: 'bad' }))} />
      <p className="field-hint">
        האפשרויות הקרובות מוצגות למטה — לא כהמלצה. בתצוגה המתקדמת: מה היה צריך להשתנות ({result.nearMiss.length > 0 ? 'כולל כמה הון חסר' : 'והתנאים'}), ומה לבקש מהיזם.
      </p>
    </div>
  );
}

/**
 * "Why a loan, when you have your own money?": the taxes due before delivery (by kind) against your money, the gap,
 * and every way to finance it — the one the calculation assumed marked. A mortgage on the new apartment cannot fund
 * them: it does not exist yet.
 */
export function FundingNeedCard({ need, monthly }: { need: FundingNeed; monthly: number | null }) {
  const parts = [
    { key: 'levy', label: 'היטל השבחה', value: need.taxes.levy, cls: 'fn-levy' },
    { key: 'cg', label: need.basisUnknown ? 'מס שבח (בלי מחיר רכישה)' : 'מס שבח', value: need.taxes.capitalGains, cls: 'fn-cg' },
    { key: 'vat', label: 'מע״מ על שירותי הבנייה', value: need.taxes.vat, cls: 'fn-vat' },
    { key: 'other', label: 'מס רכישה', value: need.taxes.other, cls: 'fn-other' },
  ].filter((p) => p.value >= 1000);
  const max = Math.max(need.total, need.own, 1);
  const pct = (x: number) => `${(x / max) * 100}%`;
  return (
    <figure className="viz funding-need" aria-label="למה צריך הלוואה, אם יש לכם הון עצמי">
      <figcaption className="viz-head">
        <span className="viz-title">למה צריך הלוואה, אם יש לכם הון עצמי?</span>
        <span className="viz-sub">
          המסים (כ-{formatCompactCurrency(need.total)}) מגיעים כשהתכנית מאושרת וכשיוצא היתר הבנייה — עוד לפני שיש דירה. ההון העצמי שלכם: {formatCompactCurrency(need.own)}.
        </span>
      </figcaption>
      <ul className="gap-bars">
        <li>
          <span className="gap-name">מסים לפני המסירה</span>
          <span className="gap-track fn-stack" aria-hidden="true">
            {parts.map((p) => (
              <span key={p.key} className={`fn-seg ${p.cls}`} style={{ width: pct(p.value) }} />
            ))}
          </span>
          <strong>{formatCompactCurrency(need.total)}</strong>
        </li>
        <li>
          <span className="gap-name">ההון העצמי שלכם</span>
          <span className="gap-track" aria-hidden="true">
            <span className="gap-fill gap-own" style={{ width: pct(Math.min(need.own, need.total)) }} />
            {need.gap > 0 && <span className="gap-fill gap-loan" style={{ insetInlineStart: pct(need.own), width: pct(need.gap) }} />}
          </span>
          <strong>{formatCompactCurrency(need.own)}</strong>
        </li>
      </ul>
      <ul className="fn-legend">
        {parts.map((p) => (
          <li key={p.key}>
            <span className={`sw ${p.cls}`} aria-hidden="true" />
            {p.label}: {formatCompactCurrency(p.value)}
          </li>
        ))}
        {need.gap > 0 && (
          <li>
            <span className="sw gap-loan" aria-hidden="true" />
            <strong>חסרים כ-{formatCompactCurrency(need.gap)} — צריך הלוואה</strong>
          </li>
        )}
      </ul>
      <IconFacts
        items={[
          {
            id: 'mortgage',
            icon: Bank,
            label: 'משכנתא על הדירה החדשה לא מממנת את המסים',
            sub: `הדירה עוד לא קיימת כשהמסים משולמים.${monthly && monthly > 0 ? ` ההחזר החודשי שלכם (${formatCurrency(monthly)}) רלוונטי למשכנתא אחרי המסירה.` : ''}`,
            tone: 'warn',
          },
          ...(need.basisUnknown
            ? [{ id: 'basis', icon: Question, label: 'לא הזנתם מחיר רכישה', sub: 'מס השבח חושב כאילו הקרקע עלתה 0 ₪. עם המחיר האמיתי (צמוד למדד) המס קטן — ואולי לא יחסר כסף.', tone: 'warn' as const }]
            : []),
        ]}
      />
      <p className="icon-facts-title">איך אפשר לממן את הפער</p>
      <ul className="fn-options">
        {need.options.map((o) => (
          <li key={o.id} className={o.assumed ? 'is-assumed' : ''}>
            <strong>{o.label}</strong>
            {o.assumed && (
              <span className="pill pill-good">
                <CheckCircle size={14} weight="fill" aria-hidden="true" />
                הנחנו בחישוב{o.annualRate !== null ? ` · ${formatNumber(o.annualRate * 100, 1)}% בשנה` : ''}
              </span>
            )}
            <span className="fn-detail">{o.detail}</span>
          </li>
        ))}
      </ul>
    </figure>
  );
}

/**
 * The deal as a balance: what you give — your land (housing units before realisation) and money (own, loans,
 * interest) — against what you get — the apartments' value, a part of an apartment, and cash. Both money sides on one
 * scale; their difference is the position at delivery.
 */
export function GiveGetCard({ r, R, areaSqm }: { r: StrategyResult; R: number; areaSqm: number }) {
  const g = giveGet(r, R, areaSqm);
  const max = Math.max(g.giveTotal, g.getTotal, 1);
  const w = (x: number) => `${(Math.max(0, x) / max) * 100}%`;
  const give = [
    { key: 'own', label: g.give.interest >= 1000 ? `הון עצמי (כולל ריבית ${formatCompactCurrency(g.give.interest)})` : 'הון עצמי', value: g.give.own, cls: 'gg-own' },
    { key: 'loans', label: 'הלוואות', value: g.give.loans, cls: 'gg-loan' },
  ].filter((x) => x.value >= 1000);
  const get = [
    { key: 'apts', label: 'שווי הדירות', value: g.get.apartments, cls: 'gg-apts' },
    { key: 'frac', label: 'חלק דירה (מופחת)', value: g.get.fraction, cls: 'gg-frac' },
    { key: 'cash', label: 'כסף שתקבלו', value: g.get.cash, cls: 'gg-cash' },
  ].filter((x) => x.value >= 1000);
  const net = g.getTotal - g.giveTotal;
  const priceDep = !!r.priceDependency;
  return (
    <figure className="viz give-get" aria-label="מה אתם נותנים ומה אתם מקבלים" data-tour="give-get">
      <figcaption className="viz-head">
        <span className="viz-title">מה אתם נותנים — ומה אתם מקבלים</span>
        <span className="viz-sub">במחירי היום{priceDep ? ' · תלוי במחיר שעוד לא ידוע — תרחיש' : ''}</span>
      </figcaption>
      <div className="gg-grid">
        <div className="gg-side gg-give">
          <p className="gg-head">אתם נותנים</p>
          <div className="gg-land">
            <MapTrifold size={22} weight="duotone" aria-hidden="true" />
            <span className="gg-land-text">
              <strong>הקרקע שלכם: {formatNumber(areaSqm, areaSqm % 1 === 0 ? 0 : 1)} מ״ר</strong>
              <span>
                = {formatNumber(R, 2)} <Term id="housing_units">יחידות דיור לפני מימוש</Term>
              </span>
            </span>
          </div>
          <div className="gg-bar" aria-hidden="true">
            {give.map((x) => (
              <span key={x.key} className={x.cls} style={{ width: w(x.value) }} />
            ))}
          </div>
          <ul className="gg-list">
            {give.map((x) => (
              <li key={x.key}>
                <span className={`sw ${x.cls}`} aria-hidden="true" />
                {x.label}: <strong>{formatCompactCurrency(x.value)}</strong>
              </li>
            ))}
            <li className="gg-total">כסף בסך הכול: {formatCompactCurrency(g.giveTotal)}</li>
          </ul>
        </div>
        <div className="gg-side gg-get">
          <p className="gg-head">אתם מקבלים</p>
          <div className="gg-land gg-land-get">
            <House size={22} weight="duotone" aria-hidden="true" />
            <span>
              <strong>{r.plan.wholeApartmentsRetained > 0 ? (r.plan.wholeApartmentsRetained === 1 ? 'דירה שלמה' : `${r.plan.wholeApartmentsRetained} דירות שלמות`) : 'בלי דירה שלמה'}</strong>
              {r.plan.fractionalShare > 1e-6 ? ` + ${formatNumber(r.plan.fractionalShare, 2)} מדירה` : ''}
            </span>
          </div>
          <div className="gg-bar" aria-hidden="true">
            {get.map((x) => (
              <span key={x.key} className={x.cls} style={{ width: w(x.value) }} />
            ))}
          </div>
          <ul className="gg-list">
            {get.map((x) => (
              <li key={x.key}>
                <span className={`sw ${x.cls}`} aria-hidden="true" />
                {x.label}: <strong>{formatCompactCurrency(x.value)}</strong>
              </li>
            ))}
            <li className="gg-total">בסך הכול: {formatCompactCurrency(g.getTotal)}</li>
          </ul>
        </div>
      </div>
      <p className={`gg-net ${net >= 0 ? 'pos' : 'neg'}`}>
        {net >= 0 ? '▲' : '▼'} מקבלים פחות נותנים (בכסף): <strong>{formatCompactCurrency(Math.abs(net))}</strong> {net >= 0 ? 'לטובתכם' : 'לחובתכם'} — זה{' '}
        <Term id="net_at_delivery">המצב נטו במסירה</Term>
      </p>
    </figure>
  );
}
