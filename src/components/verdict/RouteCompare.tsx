/**
 * "All options": a comparison table — one column per option (by rank), one row per measure. On phones each row shows
 * its measure as a line and the options' values side by side under it, so nothing scrolls sideways. The best value of
 * a row is marked with ★ and the words "הכי טוב" for screen readers. Explicit table roles keep the semantics when the
 * layout changes.
 */
import { CaretLeft, type Icon } from '@phosphor-icons/react';
import type { Goal, StrategyResult } from '../../domain/types';
import { debtLabel, RISK_LABELS, riskLevel } from '../../optimizer/explain';
import type { DealFamily, PriorityRoute } from '../../optimizer/families';
import { LOWER_IS_BETTER, MEASURES } from '../../optimizer/guidance';
import { outcomeOf } from '../../optimizer/visuals';
import { formatCompactCurrency, formatCurrency, formatNumber } from '../../utils/format';
import { Bank, Coins, FAMILY_ICONS, Gauge, House, Key, Target, Wallet, Question } from '../charts/icons';
import { whenText } from '../charts/Timeline';
import { StatusPill } from './RouteVisuals';

export const FAMILY_SHORT: Record<DealFamily, string> = {
  combination_paid: 'קומבינציה + תשלום',
  combination_only: 'קומבינציה בלבד',
  cash: 'מכירה במזומן',
  revenue_share: 'תמורות',
};

interface Cell {
  /** For ranking the best value of the row; null = not comparable (unknown price, words only). */
  v: number | null;
  text: string;
  sub?: string;
}
interface Row {
  id: string;
  icon: Icon;
  title: string;
  hint?: string;
  lowerIsBetter?: boolean;
  cells: Cell[];
  risk?: boolean;
}

const unknownPrice = (p: PriorityRoute) => p.kind === 'price' || !!p.r.priceDependency;

function getText(r: StrategyResult): string {
  const o = outcomeOf(r);
  const parts: string[] = [];
  if (o.wholeApartments > 0) parts.push(o.wholeApartments === 1 ? 'דירה שלמה' : `${o.wholeApartments} דירות שלמות`);
  if (o.fraction > 1e-6 && o.fractionMode === 'kept') parts.push(`${formatNumber(o.fraction, 2)} מדירה`);
  if (o.settledFraction > 1e-6) parts.push(`כסף על ${formatNumber(o.settledFraction, 2)} מדירה`);
  if (!parts.length) parts.push('כסף, בלי דירה');
  return parts.join(' + ');
}

/** When the main thing arrives: the apartment at delivery, or the largest payment you receive. */
function arrives(r: StrategyResult): string {
  if (r.plan.wholeApartmentsRetained > 0) return `הדירה במסירה — ${whenText(r.plan.completionMonth, 'delivery')}`;
  const main = r.ledger.filter((e) => e.direction === 'in' && e.category !== 'contingency_release').sort((a, b) => b.amount - a.amount)[0];
  if (!main) return '—';
  return `הכסף ${main.month <= 0 ? 'בחתימה' : whenText(main.month, main.month >= r.plan.completionMonth ? 'delivery' : 'approval')}`;
}

export function RouteCompareTable({ items, goal, onOpen }: { items: PriorityRoute[]; goal: Goal; onOpen?: (family: DealFamily) => void }) {
  if (items.length < 2) return null;
  const m = MEASURES[goal];
  const moneyGoal = goal === 'balanced' || goal === 'immediate_cash';
  const rows: Row[] = [
    { id: 'get', icon: Key, title: 'מה מקבלים', cells: items.map((p) => ({ v: null, text: getText(p.r) })) },
    {
      id: 'goal',
      icon: Target,
      title: m.label,
      hint: 'מה שחשוב לכם',
      lowerIsBetter: !!LOWER_IS_BETTER[goal],
      cells: items.map((p) => {
        const v = m.of(p.r);
        return moneyGoal && unknownPrice(p) ? { v: null, text: 'תלוי במחיר' } : { v, text: m.text(v) };
      }),
    },
    ...(goal === 'maximize_apartments'
      ? []
      : [{ id: 'apts', icon: House, title: 'דירות שלמות', cells: items.map((p) => ({ v: p.r.metrics.wholeApartments, text: formatNumber(p.r.metrics.wholeApartments, 0) })) }]),
    {
      id: 'own',
      icon: Wallet,
      title: 'כסף מכיסכם בסך הכול',
      hint: 'הון עצמי + הלוואה',
      lowerIsBetter: true,
      cells: items.map((p): Cell => {
        const r = p.r;
        const total = r.personalCapitalRequired + r.mortgageRequired;
        return {
          v: total,
          text: total > 1 ? formatCompactCurrency(total) : '₪0',
          sub: r.mortgageRequired > 1 ? `הון עצמי ${formatCompactCurrency(r.personalCapitalRequired)} · ${debtLabel(r)} ${formatCompactCurrency(r.mortgageRequired)}` : 'הכול הון עצמי',
        };
      }),
    },
    {
      id: 'monthly',
      icon: Bank,
      title: 'החזר חודשי',
      lowerIsBetter: true,
      cells: items.map((p): Cell => {
        const r = p.r;
        if (r.mortgageRequired <= 1) return { v: 0, text: 'אין' };
        return r.monthlyRepayment > 1 ? { v: r.monthlyRepayment, text: formatCurrency(r.monthlyRepayment) } : { v: 0, text: 'אין', sub: `${debtLabel(r)} נפרעת במסירה` };
      }),
    },
    {
      id: 'net',
      icon: Coins,
      title: 'מצב נטו במסירה',
      hint: 'מחירי היום',
      cells: items.map((p) => (unknownPrice(p) ? { v: null, text: 'תלוי במחיר' } : { v: p.r.delivery.netPosition, text: formatCompactCurrency(p.r.delivery.netPosition) })),
    },
    { id: 'when', icon: Key, title: 'מתי', cells: items.map((p) => ({ v: null, text: arrives(p.r) })) },
    {
      id: 'risk',
      icon: Gauge,
      title: 'רמת סיכון',
      lowerIsBetter: true,
      risk: true,
      cells: items.map((p) => {
        const l = riskLevel(p.r);
        return { v: l.points, text: RISK_LABELS[l.level] };
      }),
    },
    { id: 'price', icon: Question, title: 'תלוי במחיר שלא ידוע', cells: items.map((p) => ({ v: null, text: unknownPrice(p) ? 'כן — מוצג המחיר הדרוש' : 'לא' })) },
  ];
  const risks = items.map((p) => riskLevel(p.r).level);
  return (
    <section className="compare-glance" aria-labelledby="compare-table-title">
      <h2 id="compare-table-title" className="section-title">
        האפשרויות שלכם זו מול זו
      </h2>
      <div className="cmp-wrap">
        <table className="cmp-table" role="table" aria-labelledby="compare-table-title" style={{ '--cols': items.length } as React.CSSProperties}>
          <thead role="rowgroup">
            <tr role="row">
              <td className="cmp-corner" role="cell" />
              {items.map((p, i) => {
                const I = FAMILY_ICONS[p.family];
                return (
                  <th key={p.family} role="columnheader" scope="col" className={`cmp-opt cmp-opt-${i}`}>
                    <span className="cmp-opt-head">
                      <span className="glance-badge" aria-hidden="true">
                        {i + 1}
                      </span>
                      <I size={22} weight="duotone" aria-hidden="true" />
                    </span>
                    <span className="cmp-opt-name">{FAMILY_SHORT[p.family]}</span>
                    <StatusPill p={p} />
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody role="rowgroup">
            {rows.map((row) => {
              const known = row.cells.map((c) => c.v).filter((v): v is number => v !== null);
              const distinct = new Set(known).size > 1;
              const best = distinct ? (row.lowerIsBetter ? Math.min(...known) : Math.max(...known)) : null;
              const I = row.icon;
              return (
                <tr key={row.id} role="row">
                  <th role="rowheader" scope="row" className="cmp-row-head">
                    <I size={20} weight="duotone" aria-hidden="true" />
                    <span>
                      {row.title}
                      {row.hint && <span className="cmp-hint">{row.hint}</span>}
                      {row.lowerIsBetter && <span className="cmp-hint">פחות = טוב יותר</span>}
                    </span>
                  </th>
                  {row.cells.map((c, i) => {
                    const isBest = best !== null && c.v !== null && Math.abs(c.v - best) < 1e-6;
                    return (
                      <td key={i} role="cell" className={`cmp-cell cmp-opt-${i} ${isBest ? 'is-best' : ''}`} data-opt={i + 1}>
                        {row.risk && (
                          <span className={`glance-risk risk-${risks[i]}`} aria-hidden="true">
                            {[0, 1, 2].map((s) => (
                              <span key={s} className={s <= ['low', 'medium', 'high'].indexOf(risks[i]) ? 'on' : ''} />
                            ))}
                          </span>
                        )}
                        <strong>{c.text}</strong>
                        {isBest && (
                          <span className="cmp-best">
                            <span aria-hidden="true">★</span>
                            <span className="sr-only">הכי טוב בשורה</span>
                          </span>
                        )}
                        {c.sub && <span className="cmp-sub">{c.sub}</span>}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
            {onOpen && (
              <tr role="row" className="cmp-actions">
                <td className="cmp-corner" role="cell" />
                {items.map((p, i) => (
                  <td key={p.family} role="cell" className={`cmp-cell cmp-opt-${i}`}>
                    <button type="button" className="btn-secondary btn-small cmp-open" onClick={() => onOpen(p.family)} aria-label={`פרטים: אפשרות ${i + 1}, ${FAMILY_SHORT[p.family]}`}>
                      פרטים
                      <CaretLeft size={16} weight="bold" aria-hidden="true" />
                    </button>
                  </td>
                ))}
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
