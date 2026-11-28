/**
 * A live guide (WalkMe style): a dimmed screen with a spotlight around the real element and a card that explains it —
 * one step at a time, with next / back / skip. Keyboard: Esc closes, ← / → move (right-to-left: ← is forward), Tab
 * stays inside the card. On phones the card docks to the top or bottom edge away from the spotlight; on larger
 * screens it sits beside the element, always inside the viewport. Steps whose element is not shown are skipped.
 */
import { CaretLeft, CaretRight, X } from '@phosphor-icons/react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { TourStep } from './steps';

const PAD = 8;
const GAP = 12;
const MARGIN = 10;

const visible = (el: Element | null): el is HTMLElement => {
  if (!el) return false;
  const r = (el as HTMLElement).getBoundingClientRect();
  return r.width > 0 && r.height > 0;
};
const find = (selector: string): HTMLElement | null => {
  for (const el of document.querySelectorAll(selector)) if (visible(el)) return el as HTMLElement;
  return null;
};

export function Tour({ steps, onClose }: { steps: TourStep[]; onClose: (finished: boolean) => void }) {
  // Only the steps whose element is on screen when the guide opens (in order).
  const [list] = useState(() => steps.filter((s) => find(s.target)));
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [cardPos, setCardPos] = useState<{ top: number; left: number; width: number; dock: 'top' | 'bottom' | null } | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const opener = useRef<Element | null>(typeof document !== 'undefined' ? document.activeElement : null);
  const step = list[i];

  const close = useCallback(
    (finished: boolean) => {
      onClose(finished);
      const back = opener.current as HTMLElement | null;
      if (back && typeof back.focus === 'function' && document.contains(back)) back.focus();
    },
    [onClose],
  );

  // Nothing to show: close right away.
  useEffect(() => {
    if (!list.length) onClose(true);
  }, [list, onClose]);

  // Bring the element into view so it and the card fit together, then place the card below it (or, for an element
  // taller than the screen allows, dock the card at the bottom and clip the spotlight to what stays visible).
  useLayoutEffect(() => {
    if (!step) return;
    let raf = 0;
    const measure = (scroll: boolean) => {
      const t = find(step.target);
      if (!t) return;
      const vw = document.documentElement.clientWidth;
      const vh = window.innerHeight;
      const h = card.current?.offsetHeight || 260;
      const phone = vw < 640;
      const width = phone ? vw - MARGIN * 2 : Math.min(380, vw - MARGIN * 2);
      let r = t.getBoundingClientRect();
      const need = r.height + PAD * 2 + GAP + h;
      const fits = need <= vh - MARGIN * 2;
      if (scroll) {
        const wantTop = fits ? Math.max(MARGIN + PAD, (vh - need) / 2 + PAD) : MARGIN + PAD;
        window.scrollTo({ top: Math.max(0, window.scrollY + r.top - wantTop), behavior: 'auto' });
        r = t.getBoundingClientRect();
      }
      // Right-to-left: align the card's right edge with the element's right edge (phones: full width).
      const left = phone ? MARGIN : Math.max(MARGIN, Math.min(r.right - width, vw - width - MARGIN));
      if (fits || r.bottom + PAD + GAP + h <= vh - MARGIN) {
        const below = r.bottom + PAD + GAP;
        const above = r.top - PAD - GAP - h;
        const top = below + h <= vh - MARGIN ? below : above >= MARGIN ? above : vh - h - MARGIN;
        setRect(r);
        setCardPos({ top, left, width, dock: null });
      } else {
        const top = vh - h - MARGIN;
        const visibleBottom = Math.max(r.top + 24, Math.min(r.bottom, top - GAP - PAD));
        setRect(new DOMRect(r.left, r.top, r.width, visibleBottom - r.top));
        setCardPos({ top, left, width, dock: 'bottom' });
      }
    };
    const place = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => measure(false));
    };
    measure(true);
    // Once more after the card has its real height for this step's text.
    const t1 = window.setTimeout(() => measure(true), 60);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.clearTimeout(t1);
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [step]);

  // Focus the card's main button on each step, once the card is placed (a hidden card cannot take focus).
  const placed = cardPos !== null;
  useEffect(() => {
    if (placed) next.current?.focus({ preventScroll: true });
  }, [i, placed]);

  const go = (d: 1 | -1) => {
    const n = i + d;
    if (n >= list.length) return close(true);
    if (n < 0) return;
    setI(n);
  };

  // Keys work wherever focus is while the guide is open: Esc closes, ← / → move (RTL), Tab stays in the card.
  const goRef = useRef(go);
  const closeRef = useRef(close);
  useEffect(() => {
    goRef.current = go;
    closeRef.current = close;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeRef.current(false);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goRef.current(1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goRef.current(-1);
      } else if (e.key === 'Tab') {
        const f = card.current ? [...card.current.querySelectorAll<HTMLElement>('button')] : [];
        if (!f.length) return;
        const at = f.indexOf(document.activeElement as HTMLElement);
        e.preventDefault();
        const n = at < 0 ? 0 : (at + (e.shiftKey ? -1 : 1) + f.length) % f.length;
        f[n].focus();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, []);

  if (!step) return null;
  const titleId = `tour-title-${step.id}`;
  return (
    <div className="tour">
      <div className="tour-shade" aria-hidden="true" onClick={(e) => e.stopPropagation()} />
      {rect && (
        <div
          className="tour-spot"
          aria-hidden="true"
          style={{ top: rect.top - PAD, left: rect.left - PAD, width: rect.width + PAD * 2, height: rect.height + PAD * 2 }}
        />
      )}
      <div
        ref={card}
        className={`tour-card ${cardPos?.dock ? `tour-dock-${cardPos.dock}` : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={`${titleId}-text`}
        style={cardPos ? { top: cardPos.top, left: cardPos.left, width: cardPos.width } : { visibility: 'hidden', top: 0, left: 0 }}
      >
        <div className="tour-head">
          <span className="tour-count">
            {i + 1} מתוך {list.length}
          </span>
          <button type="button" className="tour-x" onClick={() => close(false)} aria-label="סגירת ההדרכה">
            <X size={18} weight="bold" aria-hidden="true" />
          </button>
        </div>
        <h2 id={titleId} className="tour-title">
          {step.title}
        </h2>
        <p id={`${titleId}-text`} className="tour-text">
          {step.text}
        </p>
        <div className="tour-dots" aria-hidden="true">
          {list.map((s, k) => (
            <span key={s.id} className={k === i ? 'on' : k < i ? 'done' : ''} />
          ))}
        </div>
        <div className="tour-actions">
          <button ref={next} type="button" className="btn-primary" onClick={() => go(1)}>
            {i + 1 < list.length ? 'הבא' : 'סיום'}
            {i + 1 < list.length && <CaretLeft size={18} weight="bold" aria-hidden="true" />}
          </button>
          {i > 0 && (
            <button type="button" className="btn-secondary" onClick={() => go(-1)}>
              <CaretRight size={18} weight="bold" aria-hidden="true" />
              הקודם
            </button>
          )}
          {i + 1 < list.length && (
            <button type="button" className="link-btn tour-skip" onClick={() => close(false)}>
              דילוג על ההדרכה
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
