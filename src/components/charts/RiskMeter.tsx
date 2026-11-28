/**
 * Risk as a three-step meter (low · medium · high) and the four factors behind it, each marked ✓ or ! with words.
 * An ordinal score from four factors — never a probability.
 */
import { CheckCircle, WarningCircle } from '@phosphor-icons/react';
import type { StrategyResult } from '../../domain/types';
import { RISK_LABELS, riskFactors, riskLevel } from '../../optimizer/explain';
import { RISK_ICONS } from './icons';

const STEPS = ['low', 'medium', 'high'] as const;

export function RiskMeter({ r, compact = false }: { r: StrategyResult; compact?: boolean }) {
  const lvl = riskLevel(r);
  const idx = STEPS.indexOf(lvl.level);
  return (
    <div className={`risk-meter risk-${lvl.level} ${compact ? 'risk-compact' : ''}`}>
      <div className="risk-head">
        <span className="risk-label">רמת סיכון</span>
        <strong className="risk-word">{RISK_LABELS[lvl.level]}</strong>
      </div>
      <div className="risk-bar" role="meter" aria-valuemin={0} aria-valuemax={5} aria-valuenow={lvl.points} aria-valuetext={`${RISK_LABELS[lvl.level]} (לפי 4 גורמים)`} aria-label="רמת סיכון">
        {STEPS.map((s, i) => (
          <span key={s} className={`risk-seg risk-seg-${s} ${i <= idx ? 'on' : ''}`} />
        ))}
      </div>
      {!compact && (
        <ul className="risk-factors">
          {riskFactors(r).map((f) => {
            const I = RISK_ICONS[f.id];
            return (
              <li key={f.id} className={f.on ? 'on' : 'off'}>
                <I size={18} weight="duotone" aria-hidden="true" />
                <span>{f.on ? f.text : f.offText}</span>
                {f.on ? <WarningCircle size={18} weight="fill" className="risk-mark" aria-label="גורם סיכון" /> : <CheckCircle size={18} weight="fill" className="risk-mark" aria-label="תקין" />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
