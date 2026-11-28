/**
 * Self-made inline SVG illustrations in the app palette (no external assets; CSP unchanged). Illustrations explain;
 * the numbers they show are always also in text beside them.
 */
import { useId } from 'react';
import { formatNumber } from '../../utils/format';
import { C } from './Charts';

/**
 * The lot's building as standard apartments by floor, with this holding's share highlighted (hatched as well as
 * coloured). An illustration: it does not say which apartment or floor anyone receives.
 */
export function LotTower({
  floors,
  perFloor,
  cells,
  highlight,
  highlightLabel,
  title,
  height = 260,
}: {
  floors: number;
  perFloor: number;
  cells: number;
  highlight: number;
  highlightLabel: string;
  title: string;
  height?: number;
}) {
  const id = useId().replace(/:/g, '');
  const cw = 14;
  const ch = 10;
  const gap = 3;
  const pad = 10;
  const w = perFloor * (cw + gap) - gap + pad * 2;
  const bodyH = floors * (ch + gap) - gap + pad;
  const roof = 18;
  const H = bodyH + roof + 16;
  // Highlighted cells start mid-building and run along the floors (illustrative placement only).
  const startFloor = Math.max(0, Math.floor(floors / 2) - Math.ceil(highlight / perFloor / 2));
  const startCell = startFloor * perFloor;
  const whole = Math.floor(highlight + 1e-9);
  const part = highlight - whole;
  const rects = [];
  for (let i = 0; i < floors * perFloor; i += 1) {
    if (i >= cells) break;
    const floor = Math.floor(i / perFloor);
    const col = i % perFloor;
    // Floors count from the ground up; columns from the right (RTL).
    const x = w - pad - (col + 1) * (cw + gap) + gap;
    const y = roof + pad / 2 + (floors - 1 - floor) * (ch + gap);
    const k = i - startCell;
    const full = k >= 0 && k < whole;
    const partial = k === whole && part > 1e-6;
    rects.push(
      <g key={i}>
        <rect x={x} y={y} width={cw} height={ch} rx={2} className={full ? 'tower-cell tower-mine' : 'tower-cell'} />
        {full && <rect x={x} y={y} width={cw} height={ch} rx={2} fill={`url(#hatch-${id})`} />}
        {partial && (
          <>
            <rect x={x + cw * (1 - part)} y={y} width={cw * part} height={ch} rx={2} className="tower-mine" />
            <rect x={x + cw * (1 - part)} y={y} width={cw * part} height={ch} rx={2} fill={`url(#hatch-${id})`} />
          </>
        )}
      </g>,
    );
  }
  return (
    <figure className="illus tower" aria-label={title}>
      <svg viewBox={`0 0 ${w} ${H}`} height={height} role="img" aria-label={`${title}: ${highlightLabel}`} preserveAspectRatio="xMidYMax meet">
        <defs>
          <pattern id={`hatch-${id}`} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="4" stroke="rgba(255,255,255,0.55)" strokeWidth="1.5" />
          </pattern>
          <linearGradient id={`body-${id}`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#eef3fb" />
            <stop offset="1" stopColor="#dde6f3" />
          </linearGradient>
        </defs>
        <rect x={pad / 2} y={roof - 4} width={w - pad} height={bodyH + 6} rx={6} fill={`url(#body-${id})`} stroke="#c6d3e6" />
        <path d={`M ${w * 0.3} ${roof - 4} L ${w * 0.3} 6 L ${w * 0.7} 6 L ${w * 0.7} ${roof - 4}`} fill="#dde6f3" stroke="#c6d3e6" />
        {rects}
        <rect x={0} y={H - 12} width={w} height={12} rx={3} fill="#cfe3d6" />
      </svg>
      <figcaption className="illus-caption">
        <span className="tower-key" aria-hidden="true" />
        {highlightLabel}
        <span className="illus-note">איור — לא מיקום דירה בפועל</span>
      </figcaption>
    </figure>
  );
}

/** Welcome illustration: your land plot → a building going up → keys. Decorative (the text beside says the same). */
export function WelcomeScene() {
  return (
    <svg className="illus welcome-scene" viewBox="0 0 360 150" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="ws-sky" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#e8f1ff" />
          <stop offset="1" stopColor="#f7faff" />
        </linearGradient>
      </defs>
      <rect x="0" y="0" width="360" height="150" rx="16" fill="url(#ws-sky)" />
      <circle cx="318" cy="32" r="14" fill="#f2a600" opacity="0.85" />
      {/* Land plot (right) */}
      <path d="M262 118 L330 118 L346 132 L246 132 Z" fill="#cfe3d6" stroke="#9cc5aa" />
      <path d="M270 120 L322 120 L334 130 L258 130 Z" fill="none" stroke="#257de0" strokeDasharray="4 3" strokeWidth="1.5" />
      <rect x="288" y="98" width="2" height="20" fill="#6b7280" />
      <path d="M290 98 L304 102 L290 106 Z" fill="#f47230" />
      {/* Arrow */}
      <path d="M236 92 C 222 80, 206 80, 194 90" fill="none" stroke="#93a3b8" strokeWidth="2" strokeDasharray="3 4" />
      <path d="M196 84 L190 92 L199 94" fill="none" stroke="#93a3b8" strokeWidth="2" />
      {/* Building under construction with crane (middle) */}
      <rect x="128" y="50" width="56" height="82" rx="4" fill="#dde6f3" stroke="#b7c6dc" />
      {[0, 1, 2, 3, 4, 5].map((r) =>
        [0, 1, 2].map((c) => <rect key={`${r}-${c}`} x={136 + c * 16} y={58 + r * 12} width="10" height="7" rx="1.5" fill={r < 2 ? '#c3cad5' : '#257de0'} opacity={r < 2 ? 0.6 : 0.85} />),
      )}
      <rect x="196" y="20" width="4" height="112" fill="#f2a600" />
      <rect x="150" y="20" width="76" height="4" fill="#f2a600" />
      <line x1="168" y1="24" x2="168" y2="44" stroke="#6b7280" strokeWidth="1.2" />
      <rect x="162" y="44" width="12" height="7" rx="1" fill="#f47230" />
      {/* Arrow */}
      <path d="M118 92 C 104 80, 88 80, 76 90" fill="none" stroke="#93a3b8" strokeWidth="2" strokeDasharray="3 4" />
      <path d="M78 84 L72 92 L81 94" fill="none" stroke="#93a3b8" strokeWidth="2" />
      {/* Finished home + key (left) */}
      <path d="M22 88 L46 68 L70 88 Z" fill="#257de0" />
      <rect x="28" y="88" width="36" height="44" rx="3" fill="#ffffff" stroke="#b7c6dc" />
      <rect x="40" y="108" width="12" height="24" rx="2" fill="#f47230" />
      <circle cx="56" cy="40" r="8" fill="none" stroke="#00b894" strokeWidth="3" />
      <path d="M50 46 L36 60 M40 56 L44 60 M37 59 L40 62" stroke="#00b894" strokeWidth="3" strokeLinecap="round" />
      <rect x="0" y="132" width="360" height="18" rx="0" fill="#e3ecdf" />
    </svg>
  );
}

/** Parcel → lot → your holding, as nested plots with their areas (the text list carries the numbers). */
export function ParcelZoom({ parcelSqm, lotId, lotSqm, holdingSqm }: { parcelSqm: number; lotId: string; lotSqm: number; holdingSqm: number }) {
  return (
    <figure className="illus parcel-zoom" aria-label="החלקה, המגרש והחלק שלכם">
      <svg viewBox="0 0 200 120" aria-hidden="true" focusable="false">
        <rect x="6" y="8" width="188" height="104" rx="10" fill="#eef5ee" stroke="#9cc5aa" />
        <rect x="104" y="22" width="78" height="76" rx="8" fill="#e3edfb" stroke={C.owner} strokeWidth="1.5" />
        <rect x="150" y="62" width="22" height="26" rx="4" fill={C.owner} />
        <text x="96" y="104" textAnchor="start" fontSize="13" fill="#4b5563" direction="rtl">
          חלקה 33
        </text>
        <text x="176" y="38" textAnchor="start" fontSize="13" fill="#1f2937" direction="rtl">
          מגרש {lotId}
        </text>
      </svg>
      <ul className="illus-list">
        <li>
          <span className="sw sw-parcel" aria-hidden="true" />
          חלקה 33: {formatNumber(parcelSqm, 0)} מ״ר
        </li>
        <li>
          <span className="sw sw-lot" aria-hidden="true" />
          מגרש {lotId}: {formatNumber(lotSqm, 0)} מ״ר (אחרי האיחוד והחלוקה)
        </li>
        <li>
          <span className="sw sw-you" aria-hidden="true" />
          החלק שלכם בחלקה: {formatNumber(holdingSqm, holdingSqm % 1 === 0 ? 0 : 1)} מ״ר
        </li>
      </ul>
    </figure>
  );
}
