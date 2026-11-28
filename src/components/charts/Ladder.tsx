/**
 * A threshold ladder: what each option needs on one scale (own money, or monthly repayment), with your own amount as a
 * pointer. The scale is decoration; the list beside it says each option's need and whether it is within reach.
 */
import { LockSimple, LockSimpleOpen, Question } from '@phosphor-icons/react';
import type { Rung } from '../../optimizer/visuals';

export function ThresholdLadder({
  title,
  sub,
  rungs,
  pointer,
  format,
  label,
  needWord = 'צריך',
}: {
  title: string;
  sub?: string;
  rungs: (Rung & { value?: number | null })[];
  pointer: { value: number; label: string };
  format: (x: number) => string;
  label?: string;
  needWord?: string;
}) {
  const val = (r: Rung & { value?: number | null }) => (r.value !== undefined ? r.value : r.required);
  const known = rungs.map(val).filter((x): x is number => x !== null);
  const max = Math.max(pointer.value, ...known, 1) * 1.08;
  const pos = (x: number) => `${Math.min(100, (x / max) * 100)}%`;
  return (
    <figure className="viz ladder" aria-label={label ?? title}>
      <figcaption className="viz-head">
        <span className="viz-title">{title}</span>
        {sub && <span className="viz-sub">{sub}</span>}
      </figcaption>
      <div className="ladder-scale" aria-hidden="true">
        <span className="ladder-reach" style={{ width: pos(pointer.value) }} />
        {rungs.map((r) => {
          const v = val(r);
          return v === null ? null : <span key={r.id} className={`ladder-tick ${r.reachable ? 'ok' : 'no'}`} style={{ insetInlineStart: pos(v) }} />;
        })}
        <span
          className={`ladder-pointer ${pointer.value / max < 0.2 ? 'at-start' : pointer.value / max > 0.8 ? 'at-end' : ''}`}
          style={{ insetInlineStart: pos(pointer.value) }}
        >
          <span className="ladder-pointer-label">{pointer.label}</span>
        </span>
      </div>
      <ul className="ladder-list">
        {rungs.map((r) => {
          const v = val(r);
          const Icon = v === null ? Question : r.reachable ? LockSimpleOpen : LockSimple;
          return (
            <li key={r.id} className={v === null ? 'unknown' : r.reachable ? 'ok' : 'no'}>
              <Icon size={20} weight="duotone" aria-hidden="true" />
              <span className="ladder-name">{r.title}</span>
              <span className="ladder-need">
                {v === null ? 'לא ידוע' : `${needWord} ${format(v)}`}
                {' · '}
                <strong>{v === null ? 'חסר מידע' : r.reachable ? 'בהישג' : 'מעבר ליכולת'}</strong>
                {r.priceDependent && ' · תלוי במחיר'}
              </span>
            </li>
          );
        })}
      </ul>
    </figure>
  );
}
