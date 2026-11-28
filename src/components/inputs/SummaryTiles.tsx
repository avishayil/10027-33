/** The wizard's last step: one tile per answer, with its icon and a small picture, each with a "change" button. */
import { Bank, Handshake, MapTrifold, PiggyBank, Receipt, Warning, type Icon } from '@phosphor-icons/react';
import type { DecisionEngine } from '../../hooks/useDecisionEngine';
import { formatNumber } from '../../utils/format';
import { GOAL_ICONS } from '../charts/icons';
import { UnitPictogram } from '../charts/Pictogram';
import type { WizardStep } from './Wizard';

const ICONS: Partial<Record<WizardStep, Icon>> = { land: MapTrifold, capital: PiggyBank, repayment: Bank, tax: Receipt, terms: Handshake };

export function SummaryTiles({
  engine,
  rows,
  valid,
  onGo,
}: {
  engine: DecisionEngine;
  rows: { step: WizardStep; label: string; value: string }[];
  valid: Record<WizardStep, boolean>;
  onGo: (s: WizardStep) => void;
}) {
  const R = engine.result?.rights.apartmentEquivalents ?? 0;
  return (
    <dl className="summary-tiles">
      {rows.map((r) => {
        const I = r.step === 'goal' ? GOAL_ICONS[engine.inputs.goal] : (ICONS[r.step] ?? MapTrifold);
        const ok = valid[r.step];
        return (
          <div key={r.step} className={`summary-tile ${ok ? '' : 'summary-invalid'}`}>
            <dt>
              <span className="summary-icon" aria-hidden="true">
                {ok ? <I size={22} weight="duotone" /> : <Warning size={22} weight="fill" />}
              </span>
              {r.label}
            </dt>
            <dd>
              <strong>{r.value}</strong>
              {r.step === 'land' && R > 0 && <UnitPictogram value={R} size={26} label={`${formatNumber(R, 2)} יחידות דיור לפני מימוש`} />}
              <button type="button" className="link-btn" onClick={() => onGo(r.step)} aria-label={`שינוי: ${r.label}`}>
                שינוי
              </button>
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
