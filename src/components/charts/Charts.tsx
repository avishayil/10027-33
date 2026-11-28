/**
 * The chart kit, on Recharts (SVG; prints cleanly; keyboard accessibility layer on). One theme for every chart:
 * Rubik, 20px rounded bars with the value at the tip, hairline grid, reference lines for targets, a white tooltip card
 * (value first, label second), a short entrance animation (off under prefers-reduced-motion).
 *
 * Right-to-left: bars grow from the right (the reading start), category labels sit on the right as wrapped HTML
 * (so Hebrew and mixed "1.25 מיליון ₪" text keep their direction), value labels are SVG text with an explicit RTL
 * direction. Time runs left to right. Colours: the validated categorical order (owner blue, developer orange, aqua…),
 * green/red only for better/worse with an arrow and a word. Every chart sits beside the table with the same numbers.
 */
import { useId, useMemo, type ReactNode } from 'react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  LabelList,
  Line,
  Rectangle,
  ReferenceLine,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

export const SERIES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
export const C = {
  owner: SERIES[0],
  developer: SERIES[1],
  third: SERIES[2],
  muted: '#c3cad5',
  total: '#0f4a96',
  good: '#0aac23',
  bad: '#dc3c3d',
};

/** WCAG relative luminance of a #rrggbb colour. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
/** Text colour inside a filled mark: white or near-black, whichever contrasts more with the fill. */
export const ON_SERIES = (c: string) => (contrast(luminance(c), 1) >= contrast(luminance(c), luminance('#0b0b0b')) ? '#ffffff' : '#0b0b0b');

const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const anim = () => ({ isAnimationActive: !reducedMotion(), animationDuration: 650, animationEasing: 'ease-out' as const });
const AXIS_TICK = { fontSize: 12, fill: '#4b5563', fontFamily: 'inherit' };
const GRID = '#e8ecf2';
const LABEL_W = 132;
/** Tooltips stay inside the chart horizontally (so never off a phone screen) and above the marks. */
const TIP_BASE = { allowEscapeViewBox: { x: false, y: true }, wrapperStyle: { zIndex: 5, maxWidth: 'min(260px, 68vw)' }, reverseDirection: { x: true } } as const;
/** On phones the tooltip is pinned to the chart's left edge (it always fits there); elsewhere it follows the pointer. */
const tipProps = () => (typeof window !== 'undefined' && window.innerWidth < 640 ? { ...TIP_BASE, position: { x: 4 } } : TIP_BASE);
const textWidth = (s: string) => 7.2 * s.length + 10;

/** A figure: title, plain-language subtitle, legend chips, the chart, an optional note. */
export function Figure({
  title,
  sub,
  legend,
  children,
  label,
  note,
}: {
  title?: string;
  sub?: string;
  legend?: { label: string; color: string; shape?: 'line' | 'box' }[];
  children: ReactNode;
  /** Accessible name of the figure (defaults to the title). */
  label?: string;
  note?: ReactNode;
}) {
  return (
    <figure className="viz" aria-label={label ?? title}>
      {(title || sub) && (
        <figcaption className="viz-head">
          {title && <span className="viz-title">{title}</span>}
          {sub && <span className="viz-sub">{sub}</span>}
        </figcaption>
      )}
      {legend && legend.length > 1 && (
        <ul className="viz-legend" aria-label="מקרא">
          {legend.map((l) => (
            <li key={l.label}>
              <span className={`viz-key ${l.shape === 'line' ? 'viz-key-line' : ''}`} style={{ background: l.color }} aria-hidden="true" />
              {l.label}
            </li>
          ))}
        </ul>
      )}
      <div className="viz-body">{children}</div>
      {note && <p className="viz-note">{note}</p>}
    </figure>
  );
}

/** The tooltip card: the value leads, the label follows. */
function TipCard({ lines }: { lines: { label: string; value: string; color?: string }[] }) {
  return (
    <div className="viz-tooltip" dir="rtl">
      {lines.map((l, i) => (
        <div key={i} className="viz-tooltip-row">
          {l.color && <span className="viz-tooltip-key" style={{ background: l.color }} aria-hidden="true" />}
          <strong>{l.value}</strong>
          <span>{l.label}</span>
        </div>
      ))}
    </div>
  );
}

interface TickProps {
  x?: number;
  y?: number;
  payload?: { value: string };
}
/** A right-side category label: wrapped RTL HTML (name, and a smaller second line when given). */
function CategoryTick({ x = 0, y = 0, payload, names, subs, width = LABEL_W, height = 44 }: TickProps & { names: Record<string, string>; subs?: Record<string, string | undefined>; width?: number; height?: number }) {
  const id = payload?.value ?? '';
  return (
    <foreignObject x={x + 4} y={y - height / 2} width={width - 8} height={height}>
      <div className="viz-cat" dir="rtl">
        <span>{names[id] ?? id}</span>
        {subs?.[id] && <span className="viz-cat-sub">{subs[id]}</span>}
      </div>
    </foreignObject>
  );
}

interface LabelProps {
  x?: number | string;
  y?: number | string;
  width?: number | string;
  height?: number | string;
  index?: number;
}
const num = (v: number | string | undefined) => (typeof v === 'number' ? v : Number(v ?? 0));
/** The value at a bar's data end: left of leftward bars, right of rightward ones (RTL text, explicit anchor). */
function EndLabel({ texts, negative, bold, ...p }: LabelProps & { texts: string[]; negative: boolean[]; bold?: boolean[] }) {
  const i = p.index ?? 0;
  const x = num(p.x);
  const w = num(p.width);
  const left = Math.min(x, x + w);
  const right = Math.max(x, x + w);
  const neg = negative[i];
  return (
    <text
      x={neg ? right + 6 : left - 6}
      y={num(p.y) + num(p.height) / 2}
      dy="0.35em"
      direction="rtl"
      textAnchor={neg ? 'end' : 'start'}
      className={`viz-val ${bold?.[i] ? 'viz-val-strong' : ''}`}
    >
      {texts[i]}
    </text>
  );
}

const valueMargin = (texts: string[]) => Math.min(150, Math.max(56, ...texts.map(textWidth)));
/** Two label lines when any name is long (a phone's width holds ~36 Hebrew characters). */
const labelLines = (labels: string[]): 1 | 2 => (labels.some((l) => l.length > 34) ? 2 : 1);

/**
 * The row's name above its bar, across the plot (bars start at the right): wrapped RTL HTML from the chart's left edge
 * to the baseline, so long Hebrew names stay readable on a phone.
 */
function RowLabel({
  names,
  subs,
  strong,
  lines = 1,
  parentViewBox,
  ...p
}: LabelProps & { names: string[]; subs?: (string | undefined)[]; strong?: boolean[]; lines?: 1 | 2; parentViewBox?: { x: number; width: number } }) {
  const i = p.index ?? 0;
  const right = parentViewBox ? parentViewBox.x + parentViewBox.width : 300;
  const h = lines === 2 ? 38 : 22;
  return (
    <foreignObject x={0} y={num(p.y) - h - 1} width={Math.max(40, right)} height={h}>
      <div className={`viz-row-label ${lines === 2 ? 'viz-row-label-2' : ''} ${strong?.[i] ? 'viz-row-label-strong' : ''}`} dir="rtl">
        <span>{names[i]}</span>
        {subs?.[i] && <span className="viz-cat-sub"> · {subs[i]}</span>}
      </div>
    </foreignObject>
  );
}

export interface BarRow {
  id: string;
  label: string;
  value: number;
  /** The value as text (at the bar's tip). */
  text: string;
  sub?: string;
  /** The row the story is about (accent); others are context (gray) when any row is emphasised. */
  emphasis?: boolean;
  color?: string;
}

/** Ranked horizontal bars from one baseline (the right). Negative values grow the other way from a zero line. */
export function BarList({ rows, max }: { rows: BarRow[]; max?: number }) {
  const anyEmphasis = rows.some((r) => r.emphasis);
  const signed = rows.some((r) => r.value < 0);
  const m = max ?? Math.max(1e-9, ...rows.map((r) => Math.abs(r.value)));
  const texts = rows.map((r) => r.text);
  const negative = rows.map((r) => r.value < 0);
  const colors = rows.map((r) => r.color ?? (anyEmphasis && !r.emphasis ? C.muted : C.owner));
  const margin = valueMargin(texts);
  return (
    <BarChart
      responsive
      style={{ width: '100%', height: rows.length * (labelLines(rows.map((r) => r.label + (r.sub ?? ''))) === 2 ? 74 : 58) + 8 }}
      data={rows}
      layout="vertical"
      margin={{ top: labelLines(rows.map((r) => r.label + (r.sub ?? ''))) === 2 ? 38 : 22, bottom: 2, left: margin, right: signed ? margin : 0 }}
      barCategoryGap={0}
    >
      <XAxis type="number" hide reversed domain={signed ? [-m, m] : [0, m]} />
      <YAxis type="category" dataKey="id" hide />
      {signed && <ReferenceLine x={0} stroke="#9aa4b2" strokeWidth={1.5} />}
      <Tooltip
        {...tipProps()}
        cursor={{ fill: 'rgba(37,125,224,0.06)' }}
        content={({ active, payload }) => {
          const r = active && payload?.[0]?.payload ? (payload[0].payload as BarRow) : null;
          return r ? <TipCard lines={[{ label: r.label, value: r.text }]} /> : null;
        }}
      />
      <Bar
        dataKey="value"
        barSize={18}
        {...anim()}
        shape={(p: object & { payload?: BarRow }) => <Rectangle {...p} radius={(p.payload?.value ?? 0) < 0 ? [0, 7, 7, 0] : [7, 0, 0, 7]} />}
      >
        {rows.map((r, i) => (
          <Cell key={r.id} fill={colors[i]} />
        ))}
        <LabelList content={<EndLabel texts={texts} negative={negative} bold={rows.map((r) => !!r.emphasis)} />} />
        <LabelList content={<RowLabel names={rows.map((r) => r.label)} subs={rows.map((r) => r.sub)} strong={rows.map((r) => !!r.emphasis)} lines={labelLines(rows.map((r) => r.label + (r.sub ?? '')))} />} />
      </Bar>
    </BarChart>
  );
}

export interface Part {
  key: string;
  label: string;
  value: number;
  color: string;
  text: string;
}

/** One whole split into parts: one stacked bar (labels inside where they fit), with a legend below. */
export function SegmentedBar({ parts, tall = false, legend = true }: { parts: Part[]; tall?: boolean; legend?: boolean }) {
  const shown = parts.filter((p) => p.value > 0);
  const total = shown.reduce((s, p) => s + p.value, 0);
  if (total <= 0) return null;
  const row = Object.fromEntries([['k', 'all'], ...shown.map((p) => [p.key, p.value])]);
  const h = tall ? 40 : 18;
  const last = shown.length - 1;
  return (
    <div className="viz-seg-wrap" role="img" aria-label={shown.map((p) => `${p.label}: ${p.text}`).join('; ')}>
      <BarChart responsive style={{ width: '100%', height: h }} data={[row]} layout="vertical" margin={{ top: 0, bottom: 0, left: 0, right: 0 }} barCategoryGap={0}>
        <XAxis type="number" hide reversed domain={[0, total]} />
        <YAxis type="category" dataKey="k" hide />
        <Tooltip
          {...tipProps()}
          cursor={false}
          content={({ active }) =>
            active ? <TipCard lines={shown.map((p) => ({ label: p.label, value: `${p.text} (${Math.round((p.value / total) * 100)}%)`, color: p.color }))} /> : null
          }
        />
        {shown.map((p, i) => (
          <Bar
            key={p.key}
            dataKey={p.key}
            stackId="s"
            fill={p.color}
            stroke="#fff"
            strokeWidth={2}
            barSize={h}
            {...anim()}
            radius={shown.length === 1 ? [8, 8, 8, 8] : i === 0 ? [0, 8, 8, 0] : i === last ? [8, 0, 0, 8] : 0}
          >
            {tall && (
              <LabelList
                dataKey={p.key}
                content={(lp: LabelProps) => {
                  const w = Math.abs(num(lp.width));
                  if (w < textWidth(p.text)) return null;
                  const x = Math.min(num(lp.x), num(lp.x) + num(lp.width));
                  return (
                    <text x={x + w - 10} y={num(lp.y) + num(lp.height) / 2} dy="0.35em" direction="rtl" textAnchor="start" fill={ON_SERIES(p.color)} className="viz-val viz-val-strong">
                      {p.text}
                    </text>
                  );
                }}
              />
            )}
          </Bar>
        ))}
      </BarChart>
      {legend && (
        <ul className="viz-legend viz-legend-inline">
          {shown.map((p) => (
            <li key={p.key}>
              <span className="viz-key" style={{ background: p.color }} aria-hidden="true" />
              {p.label}
              <span className="viz-legend-figure">{p.text}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** A ratio against a limit, with an optional target line. */
export function Meter({ value, max, text, marker, color = C.owner }: { value: number; max: number; text: string; marker?: { value: number; label: string }; color?: string }) {
  return (
    <div className="viz-meter" role="meter" aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} aria-valuetext={text}>
      <BarChart responsive style={{ width: '100%', height: marker ? 46 : 26 }} data={[{ k: 'm', v: Math.max(0, Math.min(value, max)) }]} layout="vertical" margin={{ top: marker ? 20 : 3, bottom: 3, left: 0, right: 0 }}>
        <XAxis type="number" hide reversed domain={[0, max]} />
        <YAxis type="category" dataKey="k" hide />
        <Bar dataKey="v" fill={color} barSize={16} radius={[8, 0, 0, 8]} background={{ fill: '#e3edfb', radius: 8 }} {...anim()} />
        {marker && <ReferenceLine x={marker.value} stroke="#1f2937" strokeWidth={2} label={{ value: marker.label, position: 'top', fill: '#1f2937', fontSize: 11 }} />}
      </BarChart>
      <span className="viz-meter-text">{text}</span>
    </div>
  );
}

export interface Step {
  label: string;
  value: number;
  text: string;
}

/** Running from / to of each bridge step (pure). */
export function bridge(steps: Step[]): (Step & { from: number; to: number })[] {
  const out: (Step & { from: number; to: number })[] = [];
  steps.forEach((s, i) => {
    const from = i === 0 ? 0 : out[i - 1].to;
    out.push({ ...s, from, to: from + s.value });
  });
  return out;
}

/** A bridge: each step moves the running total; the total closes it. Up = blue, down = red, total = dark blue. */
export function Waterfall({ steps, total }: { steps: Step[]; total: Step }) {
  const marks = bridge(steps);
  const rows = [
    ...marks.map((m, i) => ({ id: `s${i}`, label: m.label, text: m.text, range: [Math.min(m.from, m.to), Math.max(m.from, m.to)] as [number, number], color: m.value >= 0 ? C.owner : C.bad })),
    { id: 'total', label: total.label, text: total.text, range: [Math.min(0, total.value), Math.max(0, total.value)] as [number, number], color: C.total },
  ];
  const lo = Math.min(0, ...rows.map((r) => r.range[0]));
  const hi = Math.max(0, ...rows.map((r) => r.range[1]));
  const texts = rows.map((r) => r.text);
  return (
    <BarChart
      responsive
      style={{ width: '100%', height: rows.length * (labelLines(rows.map((r) => r.label)) === 2 ? 72 : 56) + 8 }}
      data={rows}
      layout="vertical"
      margin={{ top: labelLines(rows.map((r) => r.label)) === 2 ? 38 : 22, bottom: 2, left: valueMargin(texts), right: 0 }}
      barCategoryGap={0}
    >
      <CartesianGrid horizontal={false} stroke={GRID} />
      <XAxis type="number" hide reversed domain={[lo, hi]} />
      <YAxis type="category" dataKey="id" hide />
      {lo < 0 && <ReferenceLine x={0} stroke="#9aa4b2" />}
      <Tooltip
        {...tipProps()}
        cursor={{ fill: 'rgba(37,125,224,0.06)' }}
        content={({ active, payload }) => {
          const r = active && payload?.[0]?.payload ? (payload[0].payload as (typeof rows)[number]) : null;
          return r ? <TipCard lines={[{ label: r.label, value: r.text, color: r.color }]} /> : null;
        }}
      />
      <Bar dataKey="range" barSize={18} radius={6} {...anim()}>
        {rows.map((r) => (
          <Cell key={r.id} fill={r.color} />
        ))}
        <LabelList content={<EndLabel texts={texts} negative={rows.map(() => false)} bold={rows.map((r) => r.id === 'total')} />} />
        <LabelList content={<RowLabel names={rows.map((r) => r.label)} strong={rows.map((r) => r.id === 'total')} lines={labelLines(rows.map((r) => r.label))} />} />
      </Bar>
    </BarChart>
  );
}

/** Two measures per row on one scale (e.g. worth to you vs cost to the developer). */
export function PairedBars({
  rows,
  series,
}: {
  rows: { id: string; label: string; a: number | null; b: number | null; aText: string; bText: string; sub?: string }[];
  series: [{ label: string; color: string }, { label: string; color: string }];
}) {
  const m = Math.max(1e-9, ...rows.flatMap((r) => [Math.abs(r.a ?? 0), Math.abs(r.b ?? 0)]));
  const data = rows.map((r) => ({ ...r, a: r.a === null ? 0 : Math.abs(r.a), b: r.b === null ? 0 : Math.abs(r.b) }));
  const aTexts = rows.map((r) => (r.a === null ? '—' : r.aText));
  const bTexts = rows.map((r) => (r.b === null ? '—' : r.bText));
  return (
    <BarChart
      responsive
      style={{ width: '100%', height: rows.length * (labelLines(rows.map((r) => r.label + (r.sub ?? ''))) === 2 ? 86 : 70) + 8 }}
      data={data}
      layout="vertical"
      margin={{ top: labelLines(rows.map((r) => r.label + (r.sub ?? ''))) === 2 ? 40 : 24, bottom: 2, left: valueMargin([...aTexts, ...bTexts]), right: 0 }}
      barCategoryGap="34%"
      barGap={4}
    >
      <XAxis type="number" hide reversed domain={[0, m]} />
      <YAxis type="category" dataKey="id" hide />
      <Tooltip
        {...tipProps()}
        cursor={{ fill: 'rgba(37,125,224,0.06)' }}
        content={({ active, payload }) => {
          const r = active && payload?.[0]?.payload ? (payload[0].payload as (typeof rows)[number]) : null;
          return r ? (
            <TipCard
              lines={[
                { label: series[0].label, value: r.a === null ? '—' : r.aText, color: series[0].color },
                { label: series[1].label, value: r.b === null ? '—' : r.bText, color: series[1].color },
              ]}
            />
          ) : null;
        }}
      />
      <Bar dataKey="a" name={series[0].label} fill={series[0].color} barSize={14} radius={[7, 0, 0, 7]} minPointSize={0} {...anim()}>
        <LabelList content={<EndLabel texts={aTexts} negative={rows.map(() => false)} />} />
        <LabelList content={<RowLabel names={rows.map((r) => r.label)} subs={rows.map((r) => r.sub)} lines={labelLines(rows.map((r) => r.label + (r.sub ?? '')))} />} />
      </Bar>
      <Bar dataKey="b" name={series[1].label} fill={series[1].color} barSize={14} radius={[7, 0, 0, 7]} {...anim()}>
        <LabelList content={<EndLabel texts={bTexts} negative={rows.map(() => false)} />} />
      </Bar>
    </BarChart>
  );
}

/** Ranges on one shared axis (e.g. the combination % where each side accepts): one lane per series, a marker line. */
export function RangeAxis({
  min,
  max,
  ticks,
  format,
  rows,
  marker,
}: {
  min: number;
  max: number;
  ticks: number[];
  format: (x: number) => string;
  rows: { id: string; label: string; ranges: { from: number; to: number; color: string; label: string; lane: number }[] }[];
  marker?: { value: number; label: string };
}) {
  const lanes = Math.max(1, ...rows.flatMap((r) => r.ranges.map((g) => g.lane + 1)));
  const laneColor = (lane: number) => rows.flatMap((r) => r.ranges).find((g) => g.lane === lane)?.color ?? C.muted;
  const laneLabel = (lane: number) => rows.flatMap((r) => r.ranges).find((g) => g.lane === lane)?.label ?? '';
  // One category per (row, lane); up to two intervals per lane drawn in the same slot.
  const data = rows.flatMap((r) =>
    Array.from({ length: lanes }, (_, lane) => {
      const gs = r.ranges.filter((g) => g.lane === lane);
      const span = (g?: { from: number; to: number }) => (g ? ([g.from, Math.max(g.to, g.from + (max - min) * 0.006)] as [number, number]) : undefined);
      return { id: `${r.id}|${lane}`, lane, row: r.label, r0: span(gs[0]), r1: span(gs[1]), text0: gs[0] ? `${format(gs[0].from)}–${format(gs[0].to)}` : '', text1: gs[1] ? `${format(gs[1].from)}–${format(gs[1].to)}` : '' };
    }),
  );
  const names = Object.fromEntries(data.map((d) => [d.id, d.lane === Math.floor((lanes - 1) / 2) ? d.row : '']));
  const h = data.length * 16 + rows.length * 14 + 40;
  return (
    <BarChart responsive style={{ width: '100%', height: h }} data={data} layout="vertical" margin={{ top: marker ? 22 : 6, bottom: 4, left: 14, right: 0 }} barCategoryGap={3} barGap={-12}>
      <CartesianGrid horizontal={false} stroke={GRID} />
      <XAxis type="number" reversed domain={[min, max]} ticks={ticks} tickFormatter={format} tick={AXIS_TICK} axisLine={{ stroke: '#c3cad5' }} tickLine={false} />
      <YAxis type="category" dataKey="id" orientation="right" width={LABEL_W} axisLine={false} tickLine={false} interval={0} tick={<CategoryTick names={names} height={48} />} />
      <Tooltip
        {...tipProps()}
        cursor={{ fill: 'rgba(37,125,224,0.06)' }}
        content={({ active, payload }) => {
          const d = active && payload?.[0]?.payload ? (payload[0].payload as (typeof data)[number]) : null;
          if (!d) return null;
          const v = [d.text0, d.text1].filter(Boolean).join(' · ') || 'לא נמצא בטווח';
          return <TipCard lines={[{ label: `${d.row} — ${laneLabel(d.lane)}`, value: v, color: laneColor(d.lane) }]} />;
        }}
      />
      {(['r0', 'r1'] as const).map((k) => (
        <Bar key={k} dataKey={k} barSize={12} radius={6} {...anim()}>
          {data.map((d) => (
            <Cell key={d.id} fill={laneColor(d.lane)} />
          ))}
        </Bar>
      ))}
      {marker && <ReferenceLine x={marker.value} stroke="#1f2937" strokeWidth={2} label={{ value: marker.label, position: 'top', fill: '#1f2937', fontSize: 11 }} />}
    </BarChart>
  );
}

/** Three values per row on one axis (favourable · base · adverse), joined by a line. */
export function DotRange({
  rows,
  series,
  format,
}: {
  rows: { id: string; label: string; values: (number | null)[]; emphasis?: boolean }[];
  series: { label: string; color: string }[];
  format: (x: number) => string;
}) {
  const all = rows.flatMap((r) => r.values.filter((v): v is number => v !== null));
  const uid = useId();
  if (!all.length) return null;
  const names = Object.fromEntries(rows.map((r) => [r.id, r.label]));
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const pad = (hi - lo) * 0.08 || Math.abs(hi) * 0.05 || 1;
  return (
    <ScatterChart responsive style={{ width: '100%', height: rows.length * 52 + 40 }} margin={{ top: 8, bottom: 4, left: 14, right: 0 }}>
      <CartesianGrid horizontal={false} stroke={GRID} />
      <XAxis type="number" dataKey="x" reversed domain={[lo - pad, hi + pad]} tickFormatter={(v: number) => format(v).replace(' ₪', '')} tick={AXIS_TICK} axisLine={{ stroke: '#c3cad5' }} tickLine={false} tickCount={4} />
      <YAxis type="category" dataKey="y" orientation="right" width={LABEL_W} axisLine={false} tickLine={false} allowDuplicatedCategory={false} interval={0} tick={<CategoryTick names={names} />} />
      <Tooltip
        {...tipProps()}
        cursor={false}
        content={({ active, payload }) => {
          const p = active && payload?.[0]?.payload ? (payload[0].payload as { y: string; s?: number }) : null;
          if (!p) return null;
          const r = rows.find((x) => x.id === p.y);
          return r ? <TipCard lines={r.values.map((v, i) => ({ label: series[i].label, value: v === null ? '—' : format(v), color: series[i].color }))} /> : null;
        }}
      />
      {rows.map((r) => {
        const vs = r.values.filter((v): v is number => v !== null);
        return vs.length > 1 ? (
          <Scatter
            key={`${uid}-span-${r.id}`}
            data={[
              { x: Math.min(...vs), y: r.id },
              { x: Math.max(...vs), y: r.id },
            ]}
            line={{ stroke: '#b6bfcc', strokeWidth: 3 }}
            shape={() => <g />}
            isAnimationActive={false}
            legendType="none"
          />
        ) : null;
      })}
      {series.map((s, i) => (
        <Scatter
          key={s.label}
          name={s.label}
          data={rows.filter((r) => r.values[i] !== null).map((r) => ({ x: r.values[i]!, y: r.id, s: i }))}
          fill={s.color}
          shape={(p: { cx?: number; cy?: number }) => <circle cx={p.cx} cy={p.cy} r={i === 1 ? 8 : 6.5} fill={s.color} stroke="#fff" strokeWidth={2} />}
          {...anim()}
        />
      ))}
    </ScatterChart>
  );
}

/** Lines over time (≤ 3 series, one axis): the first as a soft area, the rest as lines; crosshair tooltip. */
export function LineChart({
  series,
  xs,
  xLabel,
  yFormat,
  height = 220,
  markers = [],
}: {
  series: { label: string; color: string; ys: number[] }[];
  xs: number[];
  xLabel: (x: number) => string;
  yFormat: (y: number) => string;
  height?: number;
  /** Vertical lines at milestones (x on the same scale as xs), labelled. */
  markers?: { x: number; label: string }[];
}) {
  const uid = useId().replace(/:/g, '');
  const data = useMemo(() => xs.map((x, i) => Object.fromEntries([['x', x], ...series.map((s, j) => [`s${j}`, s.ys[i]])])), [xs, series]);
  return (
    <div className="viz-line" dir="ltr">
      <ComposedChart responsive style={{ width: '100%', height }} data={data} margin={{ top: 10, bottom: 0, left: 4, right: 12 }}>
        <defs>
          {series.map((s, j) => (
            <linearGradient key={j} id={`${uid}-g${j}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={s.color} stopOpacity={0.22} />
              <stop offset="100%" stopColor={s.color} stopOpacity={0.02} />
            </linearGradient>
          ))}
        </defs>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey="x" tickFormatter={xLabel} tick={AXIS_TICK} axisLine={{ stroke: '#c3cad5' }} tickLine={false} minTickGap={16} />
        <YAxis tickFormatter={yFormat} tick={AXIS_TICK} axisLine={false} tickLine={false} width={64} tickCount={5} />
        <Tooltip
          {...tipProps()}
          cursor={{ stroke: '#6b7280', strokeWidth: 1 }}
          content={({ active, payload, label }) =>
            active && payload?.length ? (
              <TipCard lines={[{ label: '', value: xLabel(Number(label)) }, ...series.map((s, j) => ({ label: s.label, value: yFormat(Number(payload.find((p) => p.dataKey === `s${j}`)?.value ?? 0)), color: s.color }))]} />
            ) : null
          }
        />
        {markers.map((m) => (
          <ReferenceLine key={m.label} x={m.x} stroke="#6b7280" strokeDasharray="4 4" label={{ value: m.label, position: 'insideTopLeft', fill: '#374151', fontSize: 12 }} />
        ))}
        {series.map((s, j) =>
          j === 0 ? (
            <Area key={j} type="monotone" dataKey={`s${j}`} name={s.label} stroke={s.color} strokeWidth={2.5} fill={`url(#${uid}-g${j})`} dot={false} activeDot={{ r: 5, stroke: '#fff', strokeWidth: 2 }} {...anim()} />
          ) : (
            <Line key={j} type="monotone" dataKey={`s${j}`} name={s.label} stroke={s.color} strokeWidth={2.5} dot={false} activeDot={{ r: 5, stroke: '#fff', strokeWidth: 2 }} {...anim()} />
          ),
        )}
      </ComposedChart>
    </div>
  );
}

/** Clean axis ticks (1 / 2 / 2.5 / 5 × 10ⁿ) covering [lo, hi]. */
export function niceTicks(lo: number, hi: number, count = 4): number[] {
  const span = Math.max(1e-9, hi - lo);
  const raw = span / count;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((s) => span / s <= count) ?? 10 * mag;
  const start = Math.floor(lo / step) * step;
  const out: number[] = [];
  for (let v = start; v <= hi + step * 0.5; v += step) out.push(Math.round(v / step) * step);
  if (out[out.length - 1] < hi) out.push(out[out.length - 1] + step);
  return out;
}
