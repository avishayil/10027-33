/**
 * The options at a glance: one small bar group per measure (what matters for your goal, whole apartments, own money,
 * borrowing, risk), each option marked by its rank number — readable the same on a phone and a desktop. Plain HTML; the
 * values are text, the bars decoration.
 */
import type { Goal } from '../../domain/types';
import { RISK_LABELS, riskLevel } from '../../optimizer/explain';
import type { DealFamily, PriorityRoute } from '../../optimizer/families';
import { LOWER_IS_BETTER, MEASURES } from '../../optimizer/guidance';
import { formatCompactCurrency, formatNumber } from '../../utils/format';
import { Bank, FAMILY_ICONS, Gauge, House, Target, Wallet } from '../charts/icons';
import type { Icon } from '@phosphor-icons/react';

export const FAMILY_SHORT: Record<DealFamily, string> = {
  combination_paid: 'קומבינציה + תשלום',
  combination_only: 'קומבינציה בלבד',
  cash: 'מכירה במזומן',
  revenue_share: 'תמורות',
};

interface Metric {
  id: string;
  icon: Icon;
  title: string;
  sub?: string;
  values: { v: number | null; text: string }[];
  lowerIsBetter?: boolean;
}

export function RouteCompareGlance({ items, goal, onOpen }: { items: PriorityRoute[]; goal: Goal; onOpen?: (family: DealFamily) => void }) {
  if (items.length < 2) return null;
  const m = MEASURES[goal];
  const unknownPrice = (p: PriorityRoute) => p.kind === 'price' || !!p.r.priceDependency;
  const metrics: Metric[] = [
    {
      id: 'goal',
      icon: Target,
      title: m.label,
      sub: 'מה שחשוב לכם',
      lowerIsBetter: !!LOWER_IS_BETTER[goal],
      values: items.map((p) => {
        const v = m.of(p.r);
        const money = goal === 'balanced' || goal === 'immediate_cash';
        return money && unknownPrice(p) ? { v: null, text: 'תלוי במחיר' } : { v, text: m.text(v) };
      }),
    },
    ...(goal === 'maximize_apartments'
      ? []
      : [{ id: 'apts', icon: House, title: 'דירות שלמות', values: items.map((p) => ({ v: p.r.metrics.wholeApartments, text: formatNumber(p.r.metrics.wholeApartments, 0) })) }]),
    {
      id: 'own',
      icon: Wallet,
      title: 'כסף מכיסכם',
      lowerIsBetter: true,
      values: items.map((p) => ({ v: p.r.personalCapitalRequired, text: p.r.personalCapitalRequired > 1 ? formatCompactCurrency(p.r.personalCapitalRequired) : '₪0' })),
    },
    ...(goal === 'minimize_risk'
      ? []
      : [
          {
            id: 'loan',
            icon: Bank,
            title: 'הלוואות',
            lowerIsBetter: true,
            values: items.map((p) => ({ v: p.r.mortgageRequired, text: p.r.mortgageRequired > 1 ? formatCompactCurrency(p.r.mortgageRequired) : 'ללא' })),
          },
        ]),
  ];
  const risks = items.map((p) => riskLevel(p.r));
  return (
    <section className="compare-glance" aria-labelledby="compare-glance-title">
      <h2 id="compare-glance-title" className="section-title">
        האפשרויות שלכם זו מול זו
      </h2>
      <ol className="glance-key" aria-label="האפשרויות">
        {items.map((p, i) => {
          const I = FAMILY_ICONS[p.family];
          return (
            <li key={p.family} className={`glance-opt glance-opt-${i}`}>
              <button type="button" className="glance-open" onClick={() => onOpen?.(p.family)} aria-label={`פתיחת אפשרות ${i + 1}: ${FAMILY_SHORT[p.family]}`}>
                <span className="glance-badge" aria-hidden="true">
                  {i + 1}
                </span>
                <I size={20} weight="duotone" aria-hidden="true" />
                <span>{FAMILY_SHORT[p.family]}</span>
              </button>
            </li>
          );
        })}
      </ol>
      <div className="glance-grid">
        {metrics.map((x) => {
          const known = x.values.map((v) => v.v).filter((v): v is number => v !== null);
          const max = Math.max(...known.map(Math.abs), 1e-9);
          const best = known.length ? (x.lowerIsBetter ? Math.min(...known) : Math.max(...known)) : null;
          const I = x.icon;
          return (
            <div key={x.id} className="glance-metric">
              <p className="glance-title">
                <I size={20} weight="duotone" aria-hidden="true" />
                <span>
                  {x.title}
                  {x.lowerIsBetter && <span className="glance-hint"> · פחות = טוב יותר</span>}
                </span>
              </p>
              <ul>
                {x.values.map((v, i) => (
                  <li key={i} className={`glance-row glance-opt-${i} ${v.v !== null && best !== null && Math.abs(v.v - best) < 1e-6 && known.length > 1 ? 'is-best' : ''}`}>
                    <span className="glance-badge" aria-label={`אפשרות ${i + 1}: ${FAMILY_SHORT[items[i].family]}`}>
                      {i + 1}
                    </span>
                    <span className="glance-bar" aria-hidden="true">
                      <span style={{ width: v.v === null ? 0 : `${Math.max(v.v > 0 ? 3 : 0, (Math.abs(v.v) / max) * 100)}%` }} />
                    </span>
                    <strong className="glance-val">{v.text}</strong>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
        <div className="glance-metric">
          <p className="glance-title">
            <Gauge size={20} weight="duotone" aria-hidden="true" />
            <span>רמת סיכון</span>
          </p>
          <ul>
            {risks.map((rk, i) => (
              <li key={i} className={`glance-row glance-opt-${i}`}>
                <span className="glance-badge" aria-label={`אפשרות ${i + 1}: ${FAMILY_SHORT[items[i].family]}`}>
                  {i + 1}
                </span>
                <span className={`glance-risk risk-${rk.level}`} aria-hidden="true">
                  {[0, 1, 2].map((s) => (
                    <span key={s} className={s <= ['low', 'medium', 'high'].indexOf(rk.level) ? 'on' : ''} />
                  ))}
                </span>
                <strong className="glance-val">{RISK_LABELS[rk.level]}</strong>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
