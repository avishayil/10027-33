/**
 * An explanation behind an ⓘ button that works by tap, click and keyboard (not hover-only `title=` text, which touch
 * and keyboard users never see). The popover is placed under (or above) the button and kept inside the viewport, so it
 * never runs off a phone screen or covers its own trigger. Esc, a second tap, or a tap outside closes it.
 */
import { Info } from '@phosphor-icons/react';
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

const MARGIN = 8;

export function InfoTip({ content, label = 'הסבר', children }: { content: ReactNode; label?: string; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; width: number } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const id = useId();

  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const b = btn.current?.getBoundingClientRect();
      const p = pop.current;
      if (!b || !p) return;
      const vw = document.documentElement.clientWidth;
      const vh = window.innerHeight;
      const width = Math.min(320, vw - MARGIN * 2);
      p.style.width = `${width}px`;
      const h = p.offsetHeight;
      // RTL: align the popover's right edge with the button's, then keep it on screen.
      let left = b.right - width;
      left = Math.max(MARGIN, Math.min(left, vw - width - MARGIN));
      const below = b.bottom + 6;
      const top = below + h > vh - MARGIN && b.top - 6 - h > MARGIN ? b.top - 6 - h : below;
      setPos({ top, left, width });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        btn.current?.focus();
      }
    };
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!btn.current?.contains(t) && !pop.current?.contains(t)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [open]);

  return (
    <span className="infotip">
      {children}
      <button
        ref={btn}
        type="button"
        className="infotip-btn"
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen((o) => !o)}
      >
        <Info size={18} weight="duotone" aria-hidden="true" />
      </button>
      {open && (
        <div
          ref={pop}
          id={id}
          role="note"
          className="infotip-pop"
          style={pos ? { top: pos.top, left: pos.left, width: pos.width } : { visibility: 'hidden', top: 0, left: 0 }}
        >
          {content}
        </div>
      )}
    </span>
  );
}
