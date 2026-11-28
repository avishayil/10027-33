import { LockSimple, ShieldCheck, Timer } from '@phosphor-icons/react';
/**
 * First-run onboarding: one question per step, so every user sees the important assumptions
 * before the first recommendation. Re-opened from the main screen to edit an answer.
 */
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { DecisionEngine } from '../../hooks/useDecisionEngine';
import { CapitalField, describeAnswers, GoalFields, LandFields, RepaymentFields, TaxFields, TermsFields } from './fields';
import { WelcomeScene } from '../charts/Illustrations';
import { AssumptionBoard, CapitalUnlocks, GoalPreview, ProjectDates, RepaymentReach, WizardStepper } from './WizardVisuals';
import { SummaryTiles } from './SummaryTiles';
import { Tour } from '../tour/Tour';
import { TOURS } from '../tour/steps';
import { loadTourSeen, saveTourSeen } from '../../hooks/storage';

export const WIZARD_STEPS = ['welcome', 'land', 'capital', 'repayment', 'goal', 'tax', 'terms', 'summary'] as const;
export type WizardStep = (typeof WIZARD_STEPS)[number];

interface Props {
  engine: DecisionEngine;
  /** Incremented by the header's "guide" button: replay the wizard tour. */
  tourRequest?: number;
  startAt?: WizardStep;
  /** True when re-opened from the main screen (answers already given). */
  editing: boolean;
  initialRemember: boolean;
  onFinish: (remember: boolean) => void;
}

export function Wizard({ engine, startAt = 'welcome', editing, initialRemember, onFinish, tourRequest = 0 }: Props) {
  const [step, setStep] = useState<WizardStep>(startAt);
  const [acknowledged, setAcknowledged] = useState(editing);
  // The tax answers are required ("don't know" counts as an answer): chosen once, or already given when editing.
  const [soleChosen, setSoleChosen] = useState(editing);
  const [basisUnknown, setBasisUnknown] = useState(editing && engine.inputs.basisText === '');
  const [remember, setRemember] = useState(initialRemember);
  const [showErrors, setShowErrors] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  // The live guide: once, the first time the land question appears (and again on request from the header).
  const [touring, setTouring] = useState(false);
  useEffect(() => {
    if (step !== 'land' || loadTourSeen().wizard) return;
    const t = window.setTimeout(() => setTouring(true), 600);
    return () => window.clearTimeout(t);
  }, [step]);
  const seenRequest = useRef(tourRequest);
  const stepRef = useRef(step);
  useEffect(() => {
    stepRef.current = step;
  }, [step]);
  useEffect(() => {
    if (tourRequest === seenRequest.current) return;
    seenRequest.current = tourRequest;
    const onWelcome = stepRef.current === 'welcome';
    const t1 = window.setTimeout(() => onWelcome && setStep('land'), 0);
    const t2 = window.setTimeout(() => setTouring(true), onWelcome ? 700 : 300);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [tourRequest]);
  const index = WIZARD_STEPS.indexOf(step);
  const { errors, inputs: i, landArea } = engine;

  useEffect(() => {
    headingRef.current?.focus();
    window.scrollTo({ top: 0 });
  }, [step]);

  const valid: Record<WizardStep, boolean> = {
    welcome: true,
    land: landArea !== null && !errors.area,
    capital: i.capitalText !== '' && !errors.capital,
    repayment: i.repaymentMode !== 'amount' || (i.repaymentText !== '' && !errors.repayment),
    goal: true,
    tax:
      soleChosen &&
      (basisUnknown || (i.basisText !== '' && !errors.basis && i.acquisitionYearText !== '' && !errors.acquisitionYear)),
    terms: acknowledged,
    summary: true,
  };
  const blockingMessage: Partial<Record<WizardStep, string>> = {
    land: 'הזינו שטח או שבר תקין כדי להמשיך.',
    capital: 'הזינו סכום — גם 0 היא תשובה. בלי זה אי אפשר לדעת מה אפשרי עבורכם.',
    repayment: 'הזינו סכום, או בחרו ״לא אקח משכנתא״ / ״עוד לא יודע/ת״.',
    tax: !soleChosen
      ? 'בחרו אם הדירה תהיה הדירה היחידה שלכם (״עוד לא יודעים״ היא תשובה).'
      : 'הזינו כמה שילמתם על הקרקע ובאיזו שנה, או בחרו ״לא יודעים / ירושה״.',
    terms: 'סמנו שקראתם את ההנחות כדי להמשיך.',
  };
  const firstInvalid = WIZARD_STEPS.find((s) => !valid[s]);

  const go = (to: WizardStep) => {
    setShowErrors(false);
    setStep(to);
  };
  const next = (e?: FormEvent) => {
    e?.preventDefault();
    if (!valid[step]) {
      setShowErrors(true);
      return;
    }
    if (step === 'summary') {
      if (firstInvalid) return go(firstInvalid);
      onFinish(remember);
      return;
    }
    go(WIZARD_STEPS[index + 1]);
  };
  const back = () => index > 0 && go(WIZARD_STEPS[index - 1]);

  const answers = describeAnswers(engine);
  const titles: Record<WizardStep, string> = {
    welcome: 'ברוכים הבאים',
    land: 'כמה קרקע יש לכם?',
    capital: 'כמה הון עצמי יש לכם?',
    repayment: 'כמה תוכלו להחזיר בחודש?',
    goal: 'מה הכי חשוב לכם?',
    tax: 'המסים שלכם',
    terms: 'חשוב לדעת לפני התוצאות',
    summary: 'בדקו את התשובות',
  };
  const whys: Partial<Record<WizardStep, string>> = {
    land: 'מהשטח נחשב כמה שווה החלק שלכם בפרויקט. זה הבסיס לכל השאר.',
    capital: 'כדי להראות לכם רק דרכים שאפשר לעמוד בהן.',
    repayment: 'כדי לדעת אם משכנתא מתאימה לכם, ובאיזה גודל.',
    goal: 'אין תשובה נכונה אחת — נמליץ לפי מה שחשוב לכם.',
    tax: 'שתי שאלות קצרות שמשנות כמה מס תשלמו.',
    terms: 'אלה ההנחות העיקריות שלנו. לא צריך לשנות כלום — אפשר לעבור הלאה.',
  };

  const rows: { step: WizardStep; label: string; value: string }[] = [
    { step: 'land', label: 'הזכויות שלי', value: answers.land },
    { step: 'capital', label: 'הון עצמי', value: answers.capital },
    { step: 'repayment', label: 'החזר חודשי', value: answers.repayment },
    { step: 'goal', label: 'מה חשוב לי', value: answers.goal },
    { step: 'tax', label: 'מסים', value: answers.tax },
    { step: 'terms', label: 'תנאים מול היזם', value: answers.terms },
  ];

  return (
    <main className="wizard">
      {touring && (
        <Tour
          steps={TOURS.wizard}
          onClose={() => {
            setTouring(false);
            saveTourSeen('wizard');
          }}
        />
      )}
      {step !== 'welcome' && <WizardStepper step={step} editing={editing} isDone={(x) => valid[x]} onGo={go} />}

      <form className="card wizard-card" onSubmit={next} noValidate>
        <h2 ref={headingRef} tabIndex={-1} className="wizard-title">
          {titles[step]}
        </h2>
        {whys[step] && <p className="wizard-why">{whys[step]}</p>}

        {step === 'welcome' && (
          <div className="welcome">
            <WelcomeScene />
            <p>
              יש לכם קרקע במתחם 13? נענה יחד על 5 שאלות קצרות, ונראה לכם את כל הדרכים — למכור, לקבל דירות מהיזם, או לבנות — ומה מתאים לכם
              ולכיס שלכם.
            </p>
            <ol className="how-it-works" aria-label="איך זה עובד">
              <li>
                <span className="how-n" aria-hidden="true">1</span>
                <strong>הקרקע שלכם</strong>
                <span>כמה מ״ר יש לכם בחלקה 33</span>
              </li>
              <li>
                <span className="how-n" aria-hidden="true">2</span>
                <strong>היכולת שלכם</strong>
                <span>הון עצמי, החזר חודשי, מה חשוב לכם והמסים</span>
              </li>
              <li>
                <span className="how-n" aria-hidden="true">3</span>
                <strong>הדרך המתאימה</strong>
                <span>דירות, כסף וסיכון — בכל מסלול</span>
              </li>
            </ol>
            <ul className="welcome-points">
              <li className="icon-line">
                <Timer size={20} weight="duotone" aria-hidden="true" />
                לוקח כדקה.
              </li>
              <li className="icon-line">
                <LockSimple size={20} weight="duotone" aria-hidden="true" />
                הכול מחושב בדפדפן שלכם. שום נתון לא נשלח לשום מקום.
              </li>
              <li className="icon-line">
                <ShieldCheck size={20} weight="duotone" aria-hidden="true" />
                התוצאות הן אומדנים — לא שומה, ייעוץ משפטי, מס או אישור בנק.
              </li>
            </ul>
          </div>
        )}
        {step === 'land' && <LandFields engine={engine} />}
        {step === 'capital' && (
          <>
            <CapitalField engine={engine} />
            <CapitalUnlocks engine={engine} />
          </>
        )}
        {step === 'repayment' && (
          <>
            <RepaymentFields engine={engine} />
            <RepaymentReach engine={engine} />
          </>
        )}
        {step === 'goal' && (
          <>
            <GoalFields engine={engine} name="wizard-goal" />
            <GoalPreview engine={engine} />
          </>
        )}
        {step === 'tax' && (
          <TaxFields engine={engine} soleChosen={soleChosen} onSoleChosen={() => setSoleChosen(true)} basisUnknown={basisUnknown} onBasisUnknown={setBasisUnknown} />
        )}
        {step === 'terms' && (
          <>
            <AssumptionBoard areaSqm={engine.landArea} lotId={engine.inputs.lotId || null} />
            <ProjectDates />
            <h3 className="wizard-subtitle">התנאים שאתם מניחים מול היזם</h3>
            <TermsFields engine={engine} />
            <label className="ack">
              <input type="checkbox" checked={acknowledged} onChange={(e) => setAcknowledged(e.target.checked)} />
              <span>הבנתי שזו הערכה, ושלפני החלטה כדאי להתייעץ עם עורך דין, שמאי ויועץ מס.</span>
            </label>
          </>
        )}
        {step === 'summary' && (
          <>
            <SummaryTiles engine={engine} rows={rows} valid={valid} onGo={go} />
            <label className="ack">
              <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
              <span>
                לשמור את התשובות <strong>בדפדפן הזה בלבד</strong>, כדי שבפעם הבאה תגיעו ישר לתוצאות. הן לא נשלחות לשום מקום,
                ואפשר למחוק אותן בכל רגע.
              </span>
            </label>
            <p className="field-hint shared-device-warning" role="note">
              במחשב משותף או ציבורי עדיף לא לשמור: מי שישתמש בדפדפן אחריכם יראה את הסכומים. השמירה היא בדפדפן (localStorage) — לא מוצפנת,
              ונמחקת רק כשתלחצו ״מחיקת התשובות השמורות״ או תנקו את נתוני הדפדפן.
            </p>
          </>
        )}

        {showErrors && !valid[step] && (
          <p className="field-error" role="alert">
            {blockingMessage[step]}
          </p>
        )}

        <div className="wizard-actions">
          <button type="submit" className="btn-primary btn-large" data-tour="next">
            {step === 'welcome' ? 'בואו נתחיל' : step === 'summary' ? 'הצגת המסלול המתאים לי' : 'המשך'}
          </button>
          {index > 0 && (
            <button type="button" className="btn-secondary" onClick={back}>
              חזרה
            </button>
          )}
          {editing && step !== 'summary' && (
            <button type="button" className="link-btn wizard-skip" onClick={() => go('summary')}>
              לסיכום התשובות
            </button>
          )}
        </div>
      </form>
    </main>
  );
}
