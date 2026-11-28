/** The guided results: one step per option (the direction first), then all options together. */
import { Check, type Icon } from '@phosphor-icons/react';

export function ResultsStepper({
  steps,
  at,
  onGo,
}: {
  steps: { key: number | 'all'; label: string; sub: string; icon: Icon }[];
  at: number | 'all';
  onGo: (k: number | 'all') => void;
}) {
  const current = steps.findIndex((s) => s.key === at);
  return (
    <nav className="results-stepper" aria-label="שלבי התוצאה" data-tour="results-stepper">
      <p className="sr-only">
        שלב {current + 1} מתוך {steps.length}
      </p>
      <ol>
        {steps.map((s, i) => {
          const state = i === current ? 'current' : i < current ? 'done' : 'todo';
          const I = state === 'done' ? Check : s.icon;
          return (
            <li key={String(s.key)} className={`rs-step rs-${state}`}>
              <button type="button" className="rs-btn" aria-current={state === 'current' ? 'step' : undefined} onClick={() => onGo(s.key)}>
                <span className="rs-dot" aria-hidden="true">
                  <I size={20} weight={state === 'done' ? 'bold' : 'duotone'} />
                </span>
                <span className="rs-text">
                  <strong>{s.label}</strong>
                  <span>{s.sub}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
