/**
 * The money timeline: one node per milestone (signing → approval/permit → construction → delivery → after), with what
 * you pay, what you receive and what you borrow then. Vertical on phones, horizontal from 640px; it reads right to
 * left like the rest of the page. The list is the text version; the connector line is decoration.
 */
import { ArrowDown, ArrowUp, Bank, Key } from '@phosphor-icons/react';
import type { Milestone, MilestoneId } from '../../optimizer/milestones';
import { formatCompactCurrency, formatNumber } from '../../utils/format';
import { MILESTONE_ICONS } from './icons';

export const MILESTONE_LABELS: Record<MilestoneId, string> = {
  signing: 'חתימה',
  approval_permit: 'אישור התכנית והיתר',
  approval: 'אישור התכנית',
  permit: 'היתר בנייה',
  construction: 'בזמן הבנייה',
  delivery: 'מסירה',
  after: 'אחרי המסירה',
};

export function whenText(month: number, id: MilestoneId): string {
  if (id === 'signing' || month <= 0) return 'היום';
  if (id === 'after') return 'בשנים שאחרי';
  const years = Math.round((month / 12) * 2) / 2;
  if (years < 1) return month === 6 ? 'בעוד כחצי שנה' : `בעוד כ-${month} חודשים`;
  return years === 1 ? 'בעוד כשנה' : years === 2 ? 'בעוד כשנתיים' : `בעוד כ-${formatNumber(years, Number.isInteger(years) ? 0 : 1)} שנים`;
}

export function MilestoneTimeline({
  milestones,
  priceDependent = false,
  apartments = 0,
  compact = false,
  monthlyAfter,
}: {
  milestones: Milestone[];
  /** Amounts that hinge on an unknown price are not shown as numbers. */
  priceDependent?: boolean;
  /** Whole apartments received at delivery (shown on the delivery node). */
  apartments?: number;
  compact?: boolean;
  /** Monthly repayment after delivery, when there is one. */
  monthlyAfter?: number;
}) {
  const money = (x: number) => (priceDependent ? 'תלוי במחיר' : formatCompactCurrency(x));
  return (
    <ol className={`milestones ${compact ? 'milestones-compact' : ''}`}>
      {milestones.map((m) => {
        const I = MILESTONE_ICONS[m.id];
        const out = m.ownerOut - (m.id === 'delivery' ? m.reserveReleased : 0);
        const lines: { key: string; cls: string; icon: typeof ArrowDown; text: string }[] = [];
        if (out > 999) lines.push({ key: 'out', cls: 'ms-out', icon: ArrowDown, text: `משלמים ${money(out)}` });
        if (m.ownerIn > 999) lines.push({ key: 'in', cls: 'ms-in', icon: ArrowUp, text: `מקבלים ${money(m.ownerIn)}` });
        if (m.loansDrawn > 999) lines.push({ key: 'loan', cls: 'ms-loan', icon: Bank, text: `הלוואה ${formatCompactCurrency(m.loansDrawn)}` });
        if (m.id === 'delivery' && apartments > 0) lines.push({ key: 'apt', cls: 'ms-apt', icon: Key, text: apartments === 1 ? 'מקבלים דירה' : `מקבלים ${apartments} דירות` });
        if (m.id === 'after' && monthlyAfter && monthlyAfter > 1) lines.push({ key: 'monthly', cls: 'ms-loan', icon: Bank, text: `החזר ${formatCompactCurrency(monthlyAfter)} לחודש` });
        if (!lines.length) lines.push({ key: 'none', cls: 'ms-none', icon: ArrowDown, text: 'אין תשלום' });
        return (
          <li key={m.id} className={`ms ms-${m.id}`}>
            <span className="ms-node" aria-hidden="true">
              <I size={compact ? 18 : 22} weight="duotone" />
            </span>
            <span className="ms-head">
              <strong className="ms-title">{MILESTONE_LABELS[m.id]}</strong>
              <span className="ms-when">{whenText(m.month, m.id)}</span>
            </span>
            <ul className="ms-lines">
              {lines.map(({ key, cls, icon: L, text }) => (
                <li key={key} className={cls}>
                  {key !== 'none' && <L size={14} weight="bold" aria-hidden="true" />}
                  <span>{text}</span>
                </li>
              ))}
            </ul>
          </li>
        );
      })}
    </ol>
  );
}

/** The project's dates: base and (dashed) conservative — approval, development works, building permit, delivery. */
export function ProjectTimelineStrip({
  base,
  adverse,
}: {
  base: { approval: number; development?: number; permit: number; delivery: number };
  adverse?: { approval: number; development?: number; permit: number; delivery: number };
}) {
  const y = (m: number) => {
    if (m === 6) return 'חצי שנה';
    const v = Math.round((m / 12) * 2) / 2;
    return `${formatNumber(v, Number.isInteger(v) ? 0 : 1)} שנים`;
  };
  const max = Math.max(base.delivery, adverse?.delivery ?? 0);
  const pos = (m: number) => `${(m / max) * 100}%`;
  const row = (t: typeof base, name: string, cls: string) => (
    <div className={`strip-row ${cls}`}>
      <span className="strip-name">{name}</span>
      <span className="strip-track">
        <span className="strip-bar" style={{ insetInlineStart: 0, width: pos(t.delivery) }} />
        <span className="strip-dot" style={{ insetInlineStart: pos(t.approval) }} />
        {t.development !== undefined && <span className="strip-dot strip-dot-dev" style={{ insetInlineStart: pos(t.development) }} />}
        <span className="strip-dot strip-dot-permit" style={{ insetInlineStart: pos(t.permit) }} />
        <span className="strip-dot strip-dot-end" style={{ insetInlineStart: pos(t.delivery) }} />
      </span>
    </div>
  );
  const alt = (k: keyof typeof base) => (adverse && adverse[k] !== undefined ? ` (שמרני: ${y(adverse[k] as number)})` : '');
  return (
    <figure className="viz project-strip" aria-label="לוח הזמנים של הפרויקט">
      <figcaption className="viz-head">
        <span className="viz-title">לוח הזמנים של הפרויקט</span>
        <span className="viz-sub">הערכה — לא התחייבות; בתרחיש השמרני הכול מתעכב</span>
      </figcaption>
      <div className="strip" aria-hidden="true">
        {row(base, 'בסיס', '')}
        {adverse && row(adverse, 'שמרני', 'strip-adverse')}
      </div>
      <ul className="strip-text">
        <li>היום: חתימה</li>
        <li>
          אישור התכנית: בעוד כ{y(base.approval)}
          {alt('approval')}
        </li>
        {base.development !== undefined && (
          <li>
            עבודות פיתוח: בעוד כ-{y(base.development)}
            {alt('development')}
          </li>
        )}
        <li>
          היתר בנייה: בעוד כ-{y(base.permit)}
          {alt('permit')}
        </li>
        <li>
          מסירת הדירות: בעוד כ-{y(base.delivery)}
          {alt('delivery')}
        </li>
      </ul>
    </figure>
  );
}
