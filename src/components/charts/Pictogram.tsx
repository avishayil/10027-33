/**
 * Plain HTML/SVG visual primitives (no chart library — cheap to paint): unit pictograms, icon stats, icon fact rows
 * and step flows. Each carries its numbers as visible text; icons are decoration (aria-hidden) unless the pictogram
 * itself is the image, which then has a full accessible name.
 */
import { CaretLeft, House, type Icon } from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import { pictogramUnits } from '../../optimizer/visuals';
import { formatNumber } from '../../utils/format';

/**
 * A row of icons: one per whole unit, one partly filled for the remainder (filled from the right — the reading
 * start), and "+N" when the count is beyond the cap.
 */
export function UnitPictogram({
  value,
  icon: I = House,
  label,
  cap = 10,
  size = 40,
  tone = 'owner',
  caption,
}: {
  value: number;
  icon?: Icon;
  /** Accessible name; defaults to "{value} דירות". */
  label?: string;
  cap?: number;
  size?: number;
  tone?: 'owner' | 'developer' | 'third' | 'muted';
  caption?: ReactNode;
}) {
  const u = pictogramUnits(value, cap);
  const name = label ?? `${formatNumber(value, 2)} דירות`;
  const empty = u.whole === 0 && u.partial === 0;
  return (
    <div className={`pict pict-${tone}`} role="img" aria-label={name}>
      <div className="pict-row" aria-hidden="true">
        {Array.from({ length: u.whole }, (_, i) => (
          <span key={i} className="pict-unit pict-full" style={{ animationDelay: `${i * 60}ms` }}>
            <I size={size} weight="duotone" />
          </span>
        ))}
        {u.partial > 0 && (
          <span className="pict-unit pict-part" style={{ width: size, height: size, animationDelay: `${u.whole * 60}ms` }}>
            <I size={size} weight="regular" className="pict-ghost" />
            <span className="pict-fill" style={{ clipPath: `inset(0 0 0 ${(1 - u.partial) * 100}%)` }}>
              <I size={size} weight="duotone" />
            </span>
          </span>
        )}
        {u.overflow > 0 && <span className="pict-more">+{formatNumber(u.overflow, 1)}</span>}
        {empty && (
          <span className="pict-unit pict-none">
            <I size={size} weight="thin" />
          </span>
        )}
      </div>
      {caption && <div className="pict-caption">{caption}</div>}
    </div>
  );
}

/** A stat tile with an icon: label, a big value, an optional small line. */
export function IconStat({
  icon: I,
  label,
  value,
  sub,
  tone = 'neutral',
}: {
  icon: Icon;
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: 'neutral' | 'owner' | 'developer' | 'good' | 'warn' | 'bad';
}) {
  return (
    <div className={`icon-stat icon-stat-${tone}`}>
      <span className="icon-stat-icon" aria-hidden="true">
        <I size={24} weight="duotone" />
      </span>
      <div className="icon-stat-text">
        <span className="icon-stat-label">{label}</span>
        <strong className="icon-stat-value">{value}</strong>
        {sub && <span className="icon-stat-sub">{sub}</span>}
      </div>
    </div>
  );
}

export interface Fact {
  id: string;
  icon: Icon;
  label: ReactNode;
  value?: ReactNode;
  sub?: ReactNode;
  tone?: 'neutral' | 'good' | 'warn' | 'bad';
}

/** A list of facts, each an icon row: label, value, an optional detail. */
export function IconFacts({ items, title }: { items: Fact[]; title?: string }) {
  if (!items.length) return null;
  return (
    <div className="icon-facts">
      {title && <p className="icon-facts-title">{title}</p>}
      <ul>
        {items.map(({ id, icon: I, label, value, sub, tone = 'neutral' }) => (
          <li key={id} className={`icon-fact icon-fact-${tone}`}>
            <span className="icon-fact-icon" aria-hidden="true">
              <I size={20} weight="duotone" />
            </span>
            <span className="icon-fact-text">
              <span className="icon-fact-label">{label}</span>
              {value !== undefined && <strong className="icon-fact-value">{value}</strong>}
              {sub && <span className="icon-fact-sub">{sub}</span>}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** A short process as icon steps joined by arrows (right to left, the reading direction). */
export function StepFlow({ steps, label }: { steps: { id: string; icon: Icon; label: string; value: string; tone?: string }[]; label: string }) {
  return (
    <ol className="step-flow" aria-label={label}>
      {steps.map(({ id, icon: I, label: l, value, tone }, i) => (
        <li key={id} className={`step-flow-step ${tone ? `step-${tone}` : ''}`}>
          <span className="step-flow-icon" aria-hidden="true">
            <I size={22} weight="duotone" />
          </span>
          <span className="step-flow-text">
            <span className="step-flow-label">{l}</span>
            <strong className="step-flow-value">{value}</strong>
          </span>
          {i < steps.length - 1 && (
            <span className="step-flow-arrow" aria-hidden="true">
              <CaretLeft size={18} weight="bold" />
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}
