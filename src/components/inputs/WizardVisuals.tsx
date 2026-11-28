/**
 * Wizard visuals (rc.4): a named stepper, your land as rights and apartments, what your money and repayment unlock
 * (live from the engine), a goal preview, the assumptions as a board, and pictures beside the terms sliders. Plain
 * HTML/SVG — cheap enough to repaint on every slider move. Every number is also text.
 */
import { CaretLeft, Check, Info, Question, SealCheck, User, Warning, HourglassMedium, type Icon } from '@phosphor-icons/react';
import { useState } from 'react';
import { PROJECT_CONFIG } from '../../data/config';
import { getLot, PARCEL } from '../../data/parcel33';
import { applyScenario } from '../../data/scenarios';
import { ARRANGEMENT_PAYERS } from '../../domain/arrangements';
import { approvalMonth, completionMonth, permitMonth } from '../../domain/construction';
import { mortgageCapacity } from '../../domain/mortgage';
import { calculateRights } from '../../domain/rights';
import type { TaxArrangement } from '../../domain/types';
import type { DecisionEngine } from '../../hooks/useDecisionEngine';
import { keyAssumptions, EVIDENCE_LABELS, type AssumptionId, type Evidence } from '../../content/keyAssumptions';
import { strategyTitle } from '../../optimizer/explain';
import { FAMILY_LABELS, priorityRoutes } from '../../optimizer/families';
import { capitalLadder, combinationThresholds, mortgageLadder, towerCells } from '../../optimizer/visuals';
import { formatCompactCurrency, formatCurrency, formatNumber } from '../../utils/format';
import { Bank, Buildings, Coins, FAMILY_ICONS, Handshake, House, ListChecks, MapTrifold, PiggyBank, Target } from '../charts/icons';
import { LotTower, ParcelZoom } from '../charts/Illustrations';
import { ThresholdLadder } from '../charts/Ladder';
import { IconStat, UnitPictogram } from '../charts/Pictogram';
import { ProjectTimelineStrip } from '../charts/Timeline';
import type { WizardStep } from './Wizard';
import { Hammer, Percent, Receipt } from '@phosphor-icons/react';

const STEP_META: { step: WizardStep; label: string; icon: Icon }[] = [
  { step: 'land', label: 'הקרקע', icon: MapTrifold },
  { step: 'capital', label: 'הון עצמי', icon: PiggyBank },
  { step: 'repayment', label: 'החזר חודשי', icon: Bank },
  { step: 'goal', label: 'מה חשוב', icon: Target },
  { step: 'tax', label: 'מסים', icon: Receipt },
  { step: 'terms', label: 'תנאים', icon: Handshake },
  { step: 'summary', label: 'סיכום', icon: ListChecks },
];

/** Six named steps with icons: done ✓, current, upcoming. When editing, completed steps can be reopened. */
export function WizardStepper({ step, editing, isDone, onGo }: { step: WizardStep; editing: boolean; isDone: (s: WizardStep) => boolean; onGo: (s: WizardStep) => void }) {
  const current = STEP_META.findIndex((m) => m.step === step);
  return (
    <nav className="stepper" aria-label="שלבי השאלון" data-tour="stepper">
      <p className="sr-only">
        שלב {current + 1} מתוך {STEP_META.length}
      </p>
      <ol>
        {STEP_META.map((m, i) => {
          const state = i === current ? 'current' : i < current || (editing && isDone(m.step)) ? 'done' : 'todo';
          const I = state === 'done' ? Check : m.icon;
          const body = (
            <>
              <span className="stepper-dot" aria-hidden="true">
                <I size={20} weight={state === 'done' ? 'bold' : 'duotone'} />
              </span>
              <span className="stepper-label">{m.label}</span>
            </>
          );
          return (
            <li key={m.step} className={`stepper-step stepper-${state}`} aria-current={state === 'current' ? 'step' : undefined}>
              {editing && state === 'done' ? (
                <button type="button" className="stepper-btn" onClick={() => onGo(m.step)} aria-label={`חזרה לשלב: ${m.label}`}>
                  {body}
                </button>
              ) : (
                <span className="stepper-btn">{body}</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** Your land → your share of the lot → standard apartments, with the lot's building and your part in it. */
export function LandToRights({ engine }: { engine: DecisionEngine }) {
  const area = engine.landArea;
  if (area === null || engine.errors.area) return null;
  const lotId = engine.inputs.lotId || PROJECT_CONFIG.rights.defaultLotId;
  const info = calculateRights(area, PROJECT_CONFIG, lotId);
  const R = info.apartmentEquivalents;
  const lot = getLot(PROJECT_CONFIG.rights.tableVersion, info.lotId);
  const t = towerCells(lot, R, PROJECT_CONFIG);
  const sharePct = info.table.lotShare * 100;
  const chain: { icon: Icon; value: string; label: string }[] = [
    { icon: MapTrifold, value: `${formatNumber(area, area % 1 === 0 ? 0 : 1)} מ״ר`, label: 'בחלקה המקורית' },
    { icon: Buildings, value: `${formatNumber(sharePct, 2)}%`, label: `ממגרש ${lot.id} (בטבלת ההקצאה)` },
    { icon: House, value: formatNumber(R, 2), label: 'יחידות דיור לפני מימוש (שוות-ערך ל-100 מ״ר)' },
  ];
  return (
    <div className="land-visual" data-tour="land-visual">
      <ol className="land-chain" aria-label="מהקרקע לזכויות">
        {chain.map((c, i) => (
          <li key={c.label}>
            <span className="land-chain-icon" aria-hidden="true">
              <c.icon size={26} weight="duotone" />
            </span>
            <strong className={i === 2 ? 'land-chain-final' : undefined} aria-live={i === 2 ? 'polite' : undefined}>
              {c.value}
            </strong>
            <span>{c.label}</span>
            {i < chain.length - 1 && <CaretLeft className="land-chain-arrow" size={18} weight="bold" aria-hidden="true" />}
          </li>
        ))}
      </ol>
      <div className="land-pictures">
        <div className="land-pict">
          <p className="route-sub">הזכויות שלכם ביחידות דיור — לפני מימוש</p>
          <UnitPictogram value={R} label={`${formatNumber(R, 2)} יחידות דיור לפני מימוש`} caption={`${formatNumber(R, 2)} יחידות דיור לפני מימוש — זכויות בנייה, לא דירות בפועל. כמה דירות תקבלו תלוי בעסקה.`} />
          <ParcelZoom parcelSqm={PARCEL.area} lotId={lot.id} lotSqm={lot.area} holdingSqm={area} />
        </div>
        <LotTower
          floors={t.floors}
          perFloor={t.perFloor}
          cells={t.cells}
          highlight={t.highlight}
          title={`מגרש ${lot.id}: כ-${t.cells} יחידות דיור סטנדרט ב-${t.floors} קומות`}
          highlightLabel={`היחידות שלכם לפני מימוש: ${formatNumber(R, 2)} מתוך כ-${t.cells}`}
        />
      </div>
    </div>
  );
}

const titleOf = (r: Parameters<typeof strategyTitle>[0]) => strategyTitle(r);

/** What your own money reaches: each kind of deal's capital need against what you have. */
export function CapitalUnlocks({ engine }: { engine: DecisionEngine }) {
  const r = engine.result;
  const capital = engine.profile?.availableCapital ?? null;
  if (!r || capital === null) return null;
  const routes = priorityRoutes(r, engine.inputs.goal).slice(0, 4);
  const rungs = capitalLadder(routes, capital, titleOf);
  return (
    <div className={engine.updating ? 'live-preview is-stale' : 'live-preview'} aria-busy={engine.updating || undefined}>
      <ThresholdLadder
        title="מה ההון העצמי שלכם פותח"
        sub="כמה הון עצמי כל סוג עסקה צריך · לפני שאלת ההחזר — משכנתא עוד לא נלקחה בחשבון"
        rungs={rungs}
        pointer={{ value: capital, label: `לכם: ${formatCompactCurrency(capital)}` }}
        format={(x) => formatCompactCurrency(x)}
        needWord="מכיסכם"
      />
    </div>
  );
}

/** What your monthly repayment reaches: the loan it supports, and each route's repayment against it. */
export function RepaymentReach({ engine }: { engine: DecisionEngine }) {
  const i = engine.inputs;
  const amount = i.repaymentMode === 'amount' ? Number(i.repaymentText.replace(/[^\d]/g, '')) : 0;
  const f = PROJECT_CONFIG.financing;
  const capacity = amount > 0 ? mortgageCapacity(amount, f.nominalAnnualInterest, f.durationYears) : 0;
  const totalPaid = amount * f.durationYears * 12;
  const interest = Math.max(0, totalPaid - capacity);
  const r = engine.result;
  const routes = r ? priorityRoutes(r, i.goal).slice(0, 4) : [];
  const rungs = mortgageLadder(routes, i.repaymentMode === 'none' ? 0 : amount, titleOf)
    .filter((x) => (x.monthly ?? 0) > 1)
    .map((x) => ({ ...x, value: x.monthly }));
  return (
    <div className="repay-visual">
      {capacity > 0 && (
        <div className="repay-capacity">
          <IconStat icon={Bank} tone="owner" label="משכנתא שההחזר הזה מספיק לה, בערך" value={formatCompactCurrency(capacity)} sub={`${f.durationYears} שנה, ריבית ${formatNumber(f.nominalAnnualInterest * 100, 0)}% — אישור בפועל רק מהבנק`} />
          <figure className="viz split-figure" aria-label="מה משלמים לאורך המשכנתא">
            <figcaption className="viz-head">
              <span className="viz-title">מה משלמים לאורך {f.durationYears} שנה</span>
              <span className="viz-sub">המחשה: קרן מול ריבית</span>
            </figcaption>
            <div className="split-bar" aria-hidden="true">
              <span className="split-a" style={{ width: `${(capacity / totalPaid) * 100}%` }} />
              <span className="split-b" style={{ width: `${(interest / totalPaid) * 100}%` }} />
            </div>
            <ul className="split-legend">
              <li>
                <span className="sw sw-owner" aria-hidden="true" />
                קרן: {formatCompactCurrency(capacity)}
              </li>
              <li>
                <span className="sw sw-developer" aria-hidden="true" />
                ריבית: {formatCompactCurrency(interest)}
              </li>
              <li>סה״כ: {formatCompactCurrency(totalPaid)}</li>
            </ul>
          </figure>
        </div>
      )}
      {rungs.length > 0 && (amount > 0 || i.repaymentMode === 'none') && (
        <div className={engine.updating ? 'live-preview is-stale' : 'live-preview'} aria-busy={engine.updating || undefined}>
          <ThresholdLadder
            title="ההחזר החודשי שכל מסלול צריך"
            sub={i.repaymentMode === 'none' ? 'בחרתם בלי משכנתא — מסלולים שצריכים הלוואה נעולים' : 'מול ההחזר שתוכלו לשלם'}
            rungs={rungs}
            pointer={{ value: i.repaymentMode === 'none' ? 0 : amount, label: i.repaymentMode === 'none' ? 'בלי משכנתא' : `לכם: ${formatCurrency(amount)}` }}
            format={(x) => `${formatCurrency(x)} לחודש`}
          />
        </div>
      )}
    </div>
  );
}

/** The leading direction for the goal chosen (after the short recalculation). */
export function GoalPreview({ engine }: { engine: DecisionEngine }) {
  const r = engine.result;
  if (!r) return null;
  const first = priorityRoutes(r, engine.inputs.goal)[0];
  if (!first) return null;
  const I = FAMILY_ICONS[first.family];
  return (
    <div className={engine.updating ? 'goal-preview is-stale' : 'goal-preview'} aria-live="polite" aria-busy={engine.updating || undefined}>
      <span className="goal-preview-icon" aria-hidden="true">
        <I size={28} weight="duotone" />
      </span>
      <span>
        <span className="goal-preview-label">{first.kind === 'fits' ? 'הכיוון המוביל לפי הבחירה' : 'האפשרות הקרובה (עוד לא מתאימה)'}</span>
        <strong>{strategyTitle(first.r)}</strong>
        <span className="goal-preview-family">{FAMILY_LABELS[first.family]}</span>
      </span>
    </div>
  );
}

const EVIDENCE_ICON: Record<Evidence, Icon> = { official: SealCheck, reported: Info, assumption: Question, unverified: Warning, status: HourglassMedium };
const ASSUMPTION_ICON: Record<AssumptionId, Icon> = {
  entitlement: MapTrifold,
  apartment: Buildings,
  construction: Hammer,
  developer_price: Coins,
  taxes: Receipt,
  tax_pct: Percent,
  mortgage: Bank,
  services_cap: Handshake,
  status: HourglassMedium,
};

/** The assumptions as a board of tiles: icon, figure, short label, evidence (icon + word). One toggle for the full text. */
export function AssumptionBoard({ areaSqm = null, lotId = null }: { areaSqm?: number | null; lotId?: string | null } = {}) {
  const [full, setFull] = useState(false);
  const items = keyAssumptions({ areaSqm, lotId });
  return (
    <section className="assump-board" aria-labelledby="assump-title">
      <div className="assump-head">
        <h3 id="assump-title" className="wizard-subtitle">
          ההנחות שהכי משפיעות
        </h3>
        <button type="button" className="btn-secondary btn-small" aria-expanded={full} onClick={() => setFull((x) => !x)}>
          {full ? 'הסבר קצר' : 'הסבר מלא'}
        </button>
      </div>
      <ul className="assump-legend" aria-label="מקרא מקורות">
        {(Object.keys(EVIDENCE_LABELS) as Evidence[]).map((e) => {
          const I = EVIDENCE_ICON[e];
          return (
            <li key={e} className={`ev ev-${e}`}>
              <I size={16} weight="fill" aria-hidden="true" />
              {EVIDENCE_LABELS[e]}
            </li>
          );
        })}
      </ul>
      <ul className="assump-grid">
        {items.map((a) => {
          const I = ASSUMPTION_ICON[a.id];
          const E = EVIDENCE_ICON[a.evidence];
          return (
            <li key={a.id} className="assump-tile">
              <span className="assump-icon" aria-hidden="true">
                <I size={24} weight="duotone" />
              </span>
              <span className="assump-text">
                <strong className="assump-figure">{a.figure}</strong>
                <span className="assump-label">{full ? a.full : a.label}</span>
              </span>
              <span className={`ev ev-${a.evidence}`}>
                <E size={14} weight="fill" aria-hidden="true" />
                {EVIDENCE_LABELS[a.evidence]}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** The project's dates in the base and conservative scenarios. */
export function ProjectDates() {
  const adverse = applyScenario(PROJECT_CONFIG, 'adverse');
  return (
    <ProjectTimelineStrip
      base={{ approval: approvalMonth(PROJECT_CONFIG), development: PROJECT_CONFIG.timeline.developmentMonths, permit: permitMonth(PROJECT_CONFIG), delivery: completionMonth(PROJECT_CONFIG) }}
      adverse={{ approval: approvalMonth(adverse), development: adverse.timeline.developmentMonths, permit: permitMonth(adverse), delivery: completionMonth(adverse) }}
    />
  );
}

/** Beside the combination slider: rights × % = apartments, with the % where the combination gives whole apartments. */
export function CombinationPicture({ R, pct, min, max, equivalents }: { R: number; pct: number; min: number; max: number; equivalents: { label: string; pct: number }[] }) {
  const apts = R * pct;
  const ticks = combinationThresholds(R, { min, max });
  const pos = (x: number) => `${((x - min) / (max - min)) * 100}%`;
  return (
    <div className="comb-picture">
      <p className="comb-eq">
        <span>{formatNumber(R, 2)} זכויות</span>
        <span aria-hidden="true">×</span>
        <span>{formatNumber(pct * 100, 1)}%</span>
        <span aria-hidden="true">=</span>
        <strong>{formatNumber(apts, 2)} דירות</strong>
      </p>
      <UnitPictogram value={apts} label={`${formatNumber(apts, 2)} דירות מהקומבינציה`} size={34} />
      {(ticks.length > 0 || equivalents.length > 0) && (
        <div className="comb-ticks">
          <div className="comb-track" aria-hidden="true">
            <span className="comb-now" style={{ insetInlineStart: pos(pct) }} />
            {ticks.map((t) => (
              <span key={t.apartments} className="comb-tick comb-tick-whole" style={{ insetInlineStart: pos(t.pct) }} />
            ))}
            {equivalents
              .filter((e) => e.pct >= min && e.pct <= max)
              .map((e) => (
                <span key={e.label} className="comb-tick comb-tick-eq" style={{ insetInlineStart: pos(e.pct) }} />
              ))}
          </div>
          <ul className="comb-notes">
            {ticks.map((t) => (
              <li key={t.apartments}>
                <span className="comb-key comb-key-whole" aria-hidden="true" />
                {t.apartments === 1 ? 'דירה שלמה' : `${t.apartments} דירות שלמות`} מהקומבינציה מ-{formatNumber(t.pct * 100, 1)}%
              </li>
            ))}
            {equivalents.map((e) => (
              <li key={e.label}>
                <span className="comb-key comb-key-eq" aria-hidden="true" />
                {e.label}: כ-{formatNumber(e.pct * 100, 1)}% (שקול לפי המודל)
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

const TAX_ROWS: { key: 'levy' | 'capitalGainsTax' | 'servicesVat'; label: string }[] = [
  { key: 'levy', label: 'היטל השבחה' },
  { key: 'capitalGainsTax', label: 'מס שבח' },
  { key: 'servicesVat', label: 'מע״מ על שירותי הבנייה' },
];

/** Who pays each tax under the arrangement chosen. */
export function WhoPaysTaxes({ arrangement }: { arrangement: TaxArrangement }) {
  const p = ARRANGEMENT_PAYERS[arrangement];
  return (
    <figure className="viz who-pays" aria-label="מי משלם כל מס">
      <figcaption className="viz-head">
        <span className="viz-title">מי משלם כל מס</span>
      </figcaption>
      <ul>
        {TAX_ROWS.map((t) => {
          const dev = p[t.key] === 'developer';
          return (
            <li key={t.key}>
              <span className="who-tax">
                <Receipt size={18} weight="duotone" aria-hidden="true" />
                {t.label}
              </span>
              <span className={`who-chip ${dev ? '' : 'on'}`}>
                <User size={16} weight="duotone" aria-hidden="true" />
                אתם{dev ? '' : ' ✓'}
              </span>
              <span className={`who-chip who-dev ${dev ? 'on' : ''}`}>
                <Buildings size={16} weight="duotone" aria-hidden="true" />
                היזם{dev ? ' ✓' : ''}
              </span>
            </li>
          );
        })}
      </ul>
    </figure>
  );
}

/** Beside the markup slider: what one 100 m² apartment would cost in construction services. */
export function QuoteStack({ markup }: { markup: number }) {
  const c = PROJECT_CONFIG.construction;
  const cost = c.apartmentSizeSqm * c.costPerSqm;
  const profit = cost * markup;
  const vat = (cost + profit) * PROJECT_CONFIG.taxation.vatRate;
  const total = cost + profit + vat;
  const parts = [
    { key: 'cost', label: 'עלות בנייה', value: cost, cls: 'q-cost' },
    { key: 'profit', label: `רווח יזמי (${formatNumber(markup * 100, 1)}%)`, value: profit, cls: 'q-profit' },
    { key: 'vat', label: 'מע״מ', value: vat, cls: 'q-vat' },
  ];
  return (
    <figure className="viz quote-stack" aria-label="מחיר שירותי בנייה לדירה">
      <figcaption className="viz-head">
        <span className="viz-title">שירותי בנייה לדירת {c.apartmentSizeSqm} מ״ר: כ-{formatCompactCurrency(total)}</span>
      </figcaption>
      <div className="split-bar" aria-hidden="true">
        {parts.map((p) => (
          <span key={p.key} className={p.cls} style={{ width: `${(p.value / total) * 100}%` }} />
        ))}
      </div>
      <ul className="split-legend">
        {parts.map((p) => (
          <li key={p.key}>
            <span className={`sw ${p.cls}`} aria-hidden="true" />
            {p.label}: {formatCompactCurrency(p.value)}
          </li>
        ))}
      </ul>
    </figure>
  );
}

