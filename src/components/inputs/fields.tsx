/** Input building blocks shared by the onboarding wizard and the main screen. */
import { useId } from 'react';
import { PROJECT_CONFIG } from '../../data/config';
import { mortgageCapacity } from '../../domain/mortgage';
import { calculateRights } from '../../domain/rights';
import type { Goal, TaxArrangement } from '../../domain/types';
import type { DecisionEngine } from '../../hooks/useDecisionEngine';
import { GOAL_LABELS } from '../../optimizer/explain';
import { formatCurrency, formatNumber } from '../../utils/format';
import { CombinationPicture, LandToRights, QuoteStack, WhoPaysTaxes } from './WizardVisuals';
import { GOAL_ICONS } from '../charts/icons';
import { CPI_FIRST_YEAR, cpiFactor } from '../../data/cpi';
import { IconStat } from '../charts/Pictogram';
import { Receipt } from '@phosphor-icons/react';

/**
 * The three questions a landowner actually asks: what pays best, do I end up with an apartment, can I avoid debt.
 * "Most apartments" became "a whole apartment" — the developer releases at most one apartment per owner, so for
 * almost everyone "more apartments" means one whole apartment. Rental income follows from keeping that apartment,
 * and "cash soon" is what the no-debt route already favours (combination or selling, no loans). The advanced view
 * offers all five (ALL_GOALS); a saved goal is kept as it is.
 */
export const GOALS: Goal[] = ['balanced', 'maximize_apartments', 'minimize_risk'];
/** All five goals (advanced view; V1 / D-2). A saved goal outside the wizard's three is kept, never migrated. */
export const ALL_GOALS: Goal[] = ['balanced', 'maximize_apartments', 'passive_income', 'immediate_cash', 'minimize_risk'];

export const GOAL_HINTS: Record<Goal, string> = {
  balanced: 'מה שמשאיר לכם הכי הרבה ערך בסוף, בלי להסתכן יותר מדי. מתאים לרוב האנשים.',
  maximize_apartments: 'לגור בה או להשכיר אותה. גם אם צריך להשלים תשלום ליזם או לקחת משכנתא.',
  passive_income: 'העדיפות היא הכנסה חודשית קבועה אחרי החזרי המשכנתא.',
  immediate_cash: 'העדיפות היא לקבל כסף ביד בתוך זמן קצר.',
  minimize_risk: 'בלי משכנתא ובלי התחייבויות. גם אם זה פחות רווחי, או אומר למכור.',
};

/** Presets chosen from the engine's own thresholds for 167 m² — see DECISIONS #53. */
export const CAPITAL_PRESETS = [0, 250_000, 500_000, 750_000, 1_000_000];
export const REPAYMENT_PRESETS = [2_500, 4_000, 6_000, 8_000, 10_000];
/** Common holdings in the original parcel (m²). */
export const AREA_PRESETS = [167, 334, 500];

const pct = (x: number) => `${formatNumber(x * 100, (x * 100) % 1 === 0 ? 0 : 1)}%`;

/** Digits only, shown with thousands separators. Empty stays empty (= not answered). */
export function MoneyInput({
  id,
  value,
  onChange,
  placeholder,
  label,
  invalid,
  describedBy,
}: {
  id?: string;
  value: string;
  onChange: (raw: string) => void;
  placeholder?: string;
  label?: string;
  invalid?: boolean;
  describedBy?: string;
}) {
  const digits = value.replace(/[^\d]/g, '');
  const shown = digits === '' ? '' : new Intl.NumberFormat('he-IL').format(Number(digits));
  return (
    <div className="money-input">
      <input
        id={id}
        inputMode="numeric"
        autoComplete="off"
        value={shown}
        placeholder={placeholder}
        aria-label={label}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        onChange={(e) => onChange(e.target.value.replace(/[^\d]/g, ''))}
      />
      <span className="money-suffix" aria-hidden="true">
        ₪
      </span>
    </div>
  );
}

export function LandFields({ engine }: { engine: DecisionEngine }) {
  const { inputs: i, errors } = engine;
  const ids = { area: useId(), err: useId(), lot: useId() };
  return (
    <div className="fields">
      <div className="rights-row">
        <div className="field">
          <label htmlFor={ids.area}>כמה מ״ר קרקע בבעלותכם בחלקה המקורית?</label>
          <input
            id={ids.area}
            className="input-large"
            inputMode="decimal"
            autoComplete="off"
            value={i.areaText}
            onChange={(e) => i.setAreaText(e.target.value)}
            aria-invalid={!!errors.area || undefined}
            aria-describedby={errors.area ? ids.err : undefined}
          />
          <div className="chip-row" role="group" aria-label="שטחים נפוצים">
            {AREA_PRESETS.map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={i.areaText === String(v)}
                className={`btn-chip ${i.areaText === String(v) ? 'active' : ''}`}
                onClick={() => i.setAreaText(String(v))}
              >
                {v} מ״ר
              </button>
            ))}
          </div>
        </div>
      </div>
      {errors.area && (
        <p className="field-error" id={ids.err} role="alert">
          {errors.area}
        </p>
      )}
      <LandToRights engine={engine} />
      <p className="field-hint">
        השטח במ״ר הוא החלק שלכם בחלקה המקורית — רק דרך נוחה לתאר אותו. כל החישובים לפי הטבלאות המעודכנות
        (106(ב)): הזכאות היא חלקכם בשטח המגורים של המגרש — כל {PROJECT_CONFIG.rights.originalAreaSqm} מ״ר ≈{' '}
        {formatNumber(calculateRights(PROJECT_CONFIG.rights.originalAreaSqm, PROJECT_CONFIG, i.lotId || undefined).apartmentEquivalents, 2)} שוות-ערך
        לדירת 100 מ״ר במגרש {i.lotId || PROJECT_CONFIG.rights.defaultLotId} (בסימולציה המקובלת: {formatNumber(PROJECT_CONFIG.rights.apartmentEquivalents, 2)}). זו
        חלוקה לפי הטבלה, לא מלאי דירות בפועל, ולא קובעת בעלות משפחתית מדויקת.
      </p>
      <div className="field">
        <label htmlFor={ids.lot}>המגרש שהוקצה לכם (לא חובה)</label>
        <select id={ids.lot} value={i.lotId} onChange={(e) => i.setLotId(e.target.value)}>
          <option value="">לא יודע/ת (מחושב לפי מגרש 149)</option>
          {PROJECT_CONFIG.rights.lotIds.map((l) => (
            <option key={l} value={l}>
              מגרש {l}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

export function CapitalField({ engine }: { engine: DecisionEngine }) {
  const { inputs: i, errors } = engine;
  const ids = { input: useId(), hint: useId() };
  return (
    <div className="fields">
      <div className="field">
        <label htmlFor={ids.input}>כמה כסף פנוי תוכלו להשקיע?</label>
        <MoneyInput
          id={ids.input}
          value={i.capitalText}
          onChange={i.setCapitalText}
          placeholder="למשל 200,000"
          invalid={!!errors.capital}
          describedBy={ids.hint}
        />
      </div>
      <div className="chip-row" role="group" aria-label="סכומים נפוצים">
        {CAPITAL_PRESETS.map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={i.capitalText === String(v)}
            className={`btn-chip ${i.capitalText === String(v) ? 'active' : ''}`}
            onClick={() => i.setCapitalText(String(v))}
          >
            {v === 0 ? 'אין (0 ₪)' : formatCurrency(v)}
          </button>
        ))}
      </div>
      <p className="field-hint" id={ids.hint}>
        לא כולל כסף שתרצו לשמור בצד למקרי חירום. משכנתא רגילה לא מממנת מסים והיטל השבחה — משלמים אותם מכסף פנוי, או בהלוואה נפרדת (על נכס אחר / מהיזם) אם תאושר.
      </p>
    </div>
  );
}

export function RepaymentFields({ engine }: { engine: DecisionEngine }) {
  const { inputs: i, errors } = engine;
  const ids = { input: useId(), hint: useId() };
  const amount = Number(i.repaymentText.replace(/[^\d]/g, ''));
  const capacity =
    i.repaymentMode === 'amount' && amount > 0
      ? mortgageCapacity(amount, PROJECT_CONFIG.financing.nominalAnnualInterest, PROJECT_CONFIG.financing.durationYears)
      : null;
  return (
    <div className="fields">
      <div className="field">
        <label htmlFor={ids.input}>כמה תוכלו להחזיר בחודש על משכנתא חדשה?</label>
        <MoneyInput
          id={ids.input}
          value={i.repaymentMode === 'amount' ? i.repaymentText : ''}
          onChange={(v) => {
            i.setRepaymentMode('amount');
            i.setRepaymentText(v);
          }}
          placeholder="למשל 4,000"
          invalid={!!errors.repayment}
          describedBy={ids.hint}
        />
      </div>
      <div className="chip-row" role="group" aria-label="סכומים נפוצים">
        {REPAYMENT_PRESETS.map((v) => {
          const on = i.repaymentMode === 'amount' && i.repaymentText === String(v);
          return (
            <button
              key={v}
              type="button"
              aria-pressed={on}
              className={`btn-chip ${on ? 'active' : ''}`}
              onClick={() => {
                i.setRepaymentMode('amount');
                i.setRepaymentText(String(v));
              }}
            >
              {formatCurrency(v)}
            </button>
          );
        })}
      </div>
      <div className="chip-row" role="group" aria-label="תשובות אחרות">
        <button
          type="button"
          aria-pressed={i.repaymentMode === 'none'}
          className={`btn-chip ${i.repaymentMode === 'none' ? 'active' : ''}`}
          onClick={() => i.setRepaymentMode('none')}
        >
          לא אקח משכנתא
        </button>
        <button
          type="button"
          aria-pressed={i.repaymentMode === 'unknown'}
          className={`btn-chip ${i.repaymentMode === 'unknown' ? 'active' : ''}`}
          onClick={() => i.setRepaymentMode('unknown')}
        >
          עוד לא יודע/ת
        </button>
      </div>
      <p className="field-hint" id={ids.hint}>
        {capacity !== null
          ? `זה מספיק בערך למשכנתא של ${formatCurrency(capacity)} (25 שנה, ריבית 5%). אישור בפועל — רק מהבנק.`
          : i.repaymentMode === 'unknown'
            ? 'נסמן מסלולים שדורשים משכנתא כ״מתאים עם מימון״ ונסביר כמה החזר הם צריכים.'
            : 'כלל אצבע: ההחזר החודשי לא יעלה על כ-30% מההכנסה הפנויה של משק הבית.'}
      </p>
    </div>
  );
}

export function GoalFields({ engine, name = 'goal' }: { engine: DecisionEngine; name?: string }) {
  const { inputs: i } = engine;
  return (
    <fieldset className="fields goal-list">
      <legend className="sr-only">מה חשוב לי</legend>
      {/* A goal chosen in the advanced view (or saved earlier) stays visible and selected here. */}
      {(GOALS.includes(i.goal) ? GOALS : [...GOALS, i.goal]).map((g) => (
        <label key={g} className={`goal-option ${i.goal === g ? 'active' : ''}`}>
          <input type="radio" name={name} checked={i.goal === g} onChange={() => i.setGoal(g)} />
          <span className="goal-icon" aria-hidden="true">
            {(() => {
              const G = GOAL_ICONS[g];
              return <G size={30} weight="duotone" />;
            })()}
          </span>
          <span>
            <strong>{GOAL_LABELS[g]}</strong>
            <span className="goal-hint">{GOAL_HINTS[g]}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

function RangeField({
  label,
  hint,
  value,
  min,
  max,
  onChange,
  marks,
}: {
  label: string;
  hint: string;
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  marks: number[];
}) {
  const id = useId();
  return (
    <div className="range-field">
      <label className="range-head" htmlFor={id}>
        <span>{label}</span>
        <strong>{pct(value)}</strong>
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={0.005}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-valuetext={pct(value)}
        style={{ '--fill': `${((value - min) / (max - min)) * 100}%` } as React.CSSProperties}
      />
      <span className="range-scale" aria-hidden="true">
        {marks.map((m) => (
          <span key={m}>{pct(m)}</span>
        ))}
      </span>
      <p className="field-hint">{hint}</p>
    </div>
  );
}

export const OFFER_INCLUDES: Record<TaxArrangement, string> = {
  gross: 'כלום — כל המסים עליכם (ברוטו)',
  mixed: 'רק את היטל ההשבחה (מעורבת)',
  net: 'הכול: היטל, מס שבח ומע״מ (נטו)',
};
/** What is left on the owner under each arrangement — shown under the select. */
const OWNER_PAYS: Record<TaxArrangement, string> = {
  gross: 'היטל ההשבחה, מס השבח והמע״מ על שירותי הבנייה עליכם.',
  mixed: 'מס השבח והמע״מ על שירותי הבנייה עליכם.',
  net: 'אתם לא משלמים מסים על העסקה — אבל האחוז בהתאם נמוך יותר.',
};
export const ARRANGEMENT_SHORT: Record<TaxArrangement, string> = { gross: 'ברוטו', mixed: 'מעורבת', net: 'נטו' };

/** "The same offer is worth about X% gross or Y% net" — the developer-equivalent % of the other arrangements. */
function equivalenceHint(engine: DecisionEngine): string | null {
  const others = (engine.result?.arrangements ?? []).filter((a) => a.arrangement !== engine.inputs.taxArrangement && a.combinationPct !== null);
  if (!others.length) return null;
  const list = others.map((a) => `כ-${pct(Math.round(a.combinationPct! * 200) / 200)} ב${ARRANGEMENT_SHORT[a.arrangement]}`).join(' או ');
  return `יזם שלוקח על עצמו יותר מסים מציע אחוז נמוך יותר. לפי המודל הכלכלי (אותו רווח ליזם) ההצעה הזו שקולה ל${list}.`;
}

/** The terms sliders. The tax arrangement is fixed to a gross deal in the wizard; the advanced view can explore others. */
export function TermsFields({ engine, showArrangement = false }: { engine: DecisionEngine; showArrangement?: boolean }) {
  const { inputs: i, result } = engine;
  const c = PROJECT_CONFIG.commercial;
  const R = result?.rights.apartmentEquivalents ?? 0;
  const arrId = useId();
  const eq = equivalenceHint(engine);
  return (
    <div className="fields terms-fields">
      <RangeField
        label="אחוז קומבינציה בהצעה"
        hint={`איזה חלק מהזכויות חוזר אליכם כדירות גמורות. ב-${pct(i.combinationPct)}: ${formatNumber(R * i.combinationPct, 2)} דירות מתוך ${formatNumber(R, 2)} הזכויות שלכם. זו הנחה לבדיקה — לא הצעה מאושרת.`}
        value={i.combinationPct}
        min={c.combination.min}
        max={c.combination.max}
        onChange={i.setCombinationPct}
        marks={[c.combination.min, c.combination.default, c.combination.max]}
      />
      {R > 0 && (
        <CombinationPicture
          R={R}
          pct={i.combinationPct}
          min={c.combination.min}
          max={c.combination.max}
          equivalents={(result?.arrangements ?? [])
            .filter((a) => a.arrangement !== i.taxArrangement && a.combinationPct !== null)
            .map((a) => ({ label: `שקול ב${ARRANGEMENT_SHORT[a.arrangement]}`, pct: a.combinationPct! }))}
        />
      )}
      {showArrangement ? (
        <div className="field">
          <label htmlFor={arrId}>מה היזם משלם באחוז הזה? (לבדיקה — ההנחה הבסיסית היא עסקת ברוטו)</label>
          <select id={arrId} value={i.taxArrangement} onChange={(e) => i.setTaxArrangement(e.target.value as TaxArrangement)}>
            {(['gross', 'mixed', 'net'] as TaxArrangement[]).map((a) => (
              <option key={a} value={a}>
                {OFFER_INCLUDES[a]}
              </option>
            ))}
          </select>
          <p className="field-hint">
            {OWNER_PAYS[i.taxArrangement]} {eq}
          </p>
          <WhoPaysTaxes arrangement={i.taxArrangement} />
        </div>
      ) : (
        <div className="field">
          <p className="field-label">ההנחה: עסקת ברוטו</p>
          <p className="field-hint">
            היטל ההשבחה, מס השבח והמע״מ על שירותי הבנייה — עליכם. אם היזם יציע לשאת בחלק מהמסים, אפשר לבדוק את ההצעה בתצוגה המתקדמת. {eq}
          </p>
          <WhoPaysTaxes arrangement={i.taxArrangement} />
        </div>
      )}
      <RangeField
        label="רווח יזמי בשירותי בנייה"
        hint="התוספת שהיזם גובה מעל עלות הבנייה כשאתם משלמים על הבנייה בעצמכם. הנחה — לא הצעה מאושרת."
        value={i.developerMarkup}
        min={c.developerMarkup.min}
        max={c.developerMarkup.max}
        onChange={i.setDeveloperMarkup}
        marks={[c.developerMarkup.min, c.developerMarkup.max]}
      />
      <QuoteStack markup={i.developerMarkup} />
    </div>
  );
}

const SOLE_HOME_OPTIONS: { v: 'yes' | 'no' | 'replacement' | 'unknown'; label: string; hint: string }[] = [
  { v: 'yes', label: 'כן, דירה יחידה', hint: 'אין לכם דירה אחרת' },
  { v: 'no', label: 'לא, יש לנו דירה נוספת', hint: 'הדירה החדשה תהיה דירה נוספת' },
  { v: 'replacement', label: 'היא תחליף את הדירה הנוכחית', hint: 'נמכור את הדירה הקיימת' },
  { v: 'unknown', label: 'עוד לא יודעים', hint: 'נחשב בזהירות' },
];

/**
 * The tax questions (a wizard step, rc.5): whether the apartment will be the only home (purchase tax and mortgage
 * limits), what the land cost and when (capital-gains tax on the real gain — the price indexed to the consumer price
 * index, less the betterment levy). "Don't know" is an answer; skipping is not.
 */
export function TaxFields({
  engine,
  soleChosen,
  onSoleChosen,
  basisUnknown,
  onBasisUnknown,
}: {
  engine: DecisionEngine;
  soleChosen: boolean;
  onSoleChosen: () => void;
  basisUnknown: boolean;
  onBasisUnknown: (unknown: boolean) => void;
}) {
  const { inputs: i, errors } = engine;
  const ids = { basis: useId(), year: useId(), yearErr: useId(), hint: useId() };
  const basis = Number(i.basisText.replace(/[^\d]/g, ''));
  const year = Number(i.acquisitionYearText);
  const indexed = basis > 0 && Number.isInteger(year) && year >= CPI_FIRST_YEAR ? basis * cpiFactor(year) : null;
  return (
    <div className="fields">
      <fieldset className="goal-list sole-home">
        <legend className="field-label">אם תקבלו דירה — האם היא תהיה הדירה היחידה שלכם?</legend>
        {SOLE_HOME_OPTIONS.map((o) => (
          <label key={o.v} className={`goal-option ${soleChosen && i.soleHome === o.v ? 'active' : ''}`}>
            <input
              type="radio"
              name="sole-home"
              checked={soleChosen && i.soleHome === o.v}
              onChange={() => {
                i.setSoleHome(o.v);
                onSoleChosen();
              }}
            />
            <span>
              <strong>{o.label}</strong>
              <span className="goal-hint">{o.hint}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <p className="field-hint">משפיע על מס הרכישה אם תשלמו ליזם על השלמה לדירה שלמה (0% לדירה יחידה, עד כ-8% לנוספת), ועל שיעור המימון שבנק יאשר.</p>
      <div className="field">
        <label htmlFor={ids.basis}>כמה שילמתם על הקרקע כשנרכשה (₪, סה״כ)?</label>
        <MoneyInput
          id={ids.basis}
          value={basisUnknown ? '' : i.basisText}
          onChange={(v) => {
            onBasisUnknown(false);
            i.setBasisText(v);
          }}
          placeholder="למשל 150,000"
          invalid={!!errors.basis}
          describedBy={ids.hint}
        />
      </div>
      <div className="chip-row" role="group" aria-label="תשובות אחרות">
        <button
          type="button"
          aria-pressed={basisUnknown}
          className={`btn-chip ${basisUnknown ? 'active' : ''}`}
          onClick={() => {
            onBasisUnknown(true);
            i.setBasisText('');
            i.setAcquisitionYearText('');
          }}
        >
          לא יודעים / ירושה
        </button>
      </div>
      {!basisUnknown && i.basisText !== '' && (
        <div className="field">
          <label htmlFor={ids.year}>באיזו שנה נרכשה?</label>
          <input
            id={ids.year}
            inputMode="numeric"
            autoComplete="off"
            placeholder="למשל 2005"
            value={i.acquisitionYearText}
            onChange={(e) => i.setAcquisitionYearText(e.target.value.replace(/[^\d]/g, '').slice(0, 4))}
            aria-invalid={!!errors.acquisitionYear || undefined}
            aria-describedby={errors.acquisitionYear ? ids.yearErr : undefined}
          />
          {errors.acquisitionYear && (
            <p className="field-error" id={ids.yearErr} role="alert">
              {errors.acquisitionYear}
            </p>
          )}
        </div>
      )}
      {indexed !== null && (
        <div className="icon-stats">
          <IconStat icon={Receipt} tone="owner" label="מחיר הרכישה במחירי היום (צמוד למדד)" value={formatCurrency(Math.round(indexed / 1000) * 1000)} sub={`פי ${formatNumber(indexed / basis, 2)} מאז ${year}`} />
        </div>
      )}
      <p className="field-hint" id={ids.hint}>
        מס השבח מחושב על <strong>הרווח הריאלי</strong>: התמורה, פחות היטל ההשבחה וההוצאות, ופחות מחיר הרכישה צמוד למדד המחירים לצרכן (הסכום
        האינפלציוני אינו חייב במס; עד 1993 — 10%). בלי מחיר רכישה מוצג טווח, והמספרים לפי תרחיש של מחיר אפס. אומדן — לא חישוב של יועץ מס (למשל
        חישוב ליניארי לרכישה לפני 2001, ירושה, או פטורים).
      </p>
    </div>
  );
}

/**
 * Optional: terms of an actual developer offer and borrowing on another property. Nothing here is assumed when empty —
 * without a stated limit, a loan on another property is only a conditional route.
 */
export function OfferFields({ engine }: { engine: DecisionEngine }) {
  const { inputs: i, errors } = engine;
  const capId = useId();
  const limitId = useId();
  return (
    <details className="optional-inputs">
      <summary>יש לכם הצעה בפועל או נכס נוסף? (לא חובה)</summary>
      <div className="field">
        <label htmlFor={capId}>תקרת השתתפות היזם בהיטל ההשבחה (₪, אם ההצעה מגבילה אותה)</label>
        <MoneyInput id={capId} value={i.levyCapText} onChange={i.setLevyCapText} placeholder="ריק = בלי תקרה" invalid={!!errors.levyCap} />
      </div>
      <p className="field-hint">כמו בעסקאות מדווחות: היזם משלם את ההיטל עד סכום מסוים, והיתרה עליכם.</p>
      <label className="ack">
        <input type="checkbox" checked={i.developerPaysInterest} onChange={(e) => i.setDeveloperPaysInterest(e.target.checked)} />
        היזם נושא בריבית של הלוואת המסים (אתם מחזירים רק את הקרן)
      </label>
      {i.soleHome === 'no' && (
        <>
          <div className="field">
            <label htmlFor={limitId}>כמה תוכלו ללוות על הנכס הנוסף כדי לשלם מסים (₪)?</label>
            <MoneyInput id={limitId} value={i.otherPropertyLimitText} onChange={i.setOtherPropertyLimitText} placeholder="ריק = לא ידוע" invalid={!!errors.otherPropertyLimit} />
          </div>
          <p className="field-hint">רק אם תזינו סכום נניח שההלוואה זמינה (עד הסכום). בלי סכום — היא מוצגת כאפשרות לבדיקה בלבד.</p>
        </>
      )}
    </details>
  );
}

/** One-line descriptions of the current answers, for the wizard summary and the main screen. */
export function describeAnswers(engine: DecisionEngine) {
  const { inputs: i, landArea, result } = engine;
  const money = (t: string) => (t === '' ? 'לא הוזן' : t === '0' ? 'אין' : formatCurrency(Number(t)));
  return {
    land:
      landArea === null
        ? 'לא הוזן'
        : `${formatNumber(landArea, landArea % 1 === 0 ? 0 : 2)} מ״ר · ${formatNumber(result?.rights.apartmentEquivalents ?? 0, 2)} זכויות${i.lotId ? ` · מגרש ${i.lotId}` : ''}`,
    capital: money(i.capitalText),
    repayment:
      i.repaymentMode === 'none'
        ? 'ללא משכנתא'
        : i.repaymentMode === 'unknown'
          ? 'עוד לא ידוע'
          : i.repaymentText === ''
            ? 'לא הוזן'
            : `עד ${formatCurrency(Number(i.repaymentText))} בחודש`,
    goal: GOAL_LABELS[i.goal],
    terms: `קומבינציה ${pct(i.combinationPct)} (${ARRANGEMENT_SHORT[i.taxArrangement]}) · רווח יזמי ${pct(i.developerMarkup)}`,
    tax: [
      { yes: 'דירה יחידה', no: 'דירה נוספת', replacement: 'תחליף את הדירה הנוכחית', unknown: 'דירה יחידה: לא ידוע' }[i.soleHome],
      i.basisText === '' ? 'מחיר רכישה: לא ידוע' : `נרכשה ב-${money(i.basisText)}${i.acquisitionYearText ? ` (${i.acquisitionYearText})` : ''}`,
    ].join(' · '),
  };
}
