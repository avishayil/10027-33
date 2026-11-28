/**
 * A minimal .xlsx writer (SpreadsheetML + DrawingML charts, zipped), enough for a designed analysis workbook:
 * right-to-left sheets, Arial, styles by role (input / formula / link / key assumption / app result / note) plus per-cell
 * fills, colours, sizes, alignment and borders, merged cells, row heights, tab colours, data bars, and native Excel
 * charts (bar / column / stacked / doughnut / line) with cached data. Formulas carry their cached values (previewers
 * that do not recalculate still show numbers; Excel recalculates on open). Pure: returns the file bytes. No eval.
 */
import { strToU8, zipSync } from 'fflate';

export type Role = 'title' | 'header' | 'label' | 'input' | 'formula' | 'link' | 'key' | 'engine' | 'note' | 'check' | 'text';
export type Fmt = 'money' | 'pct' | 'dec2' | 'dec4' | 'int' | 'text' | 'year';

export interface CellSpec {
  /** The value (for a formula: its cached result). */
  v?: number | string | null;
  /** A formula without the leading "=". */
  f?: string;
  role?: Role;
  fmt?: Fmt;
  bold?: boolean;
  wrap?: boolean;
  /** Overrides: fill and font colour (RRGGBB), font size, horizontal alignment, border. */
  fill?: string;
  color?: string;
  size?: number;
  align?: 'center' | 'start' | 'end';
  valign?: 'top' | 'center';
  border?: 'box' | 'bottom' | 'none';
}
export type CellInput = CellSpec | number | string | null | undefined;

export interface ChartSeries {
  name: string;
  /** Category labels and values (cached) and the ranges they come from. */
  catRef: string;
  valRef: string;
  cats: string[];
  vals: number[];
  color?: string;
  /** Per-point colours (doughnut / single-series bars). */
  pointColors?: string[];
}
export interface ChartSpec {
  type: 'bar' | 'col' | 'doughnut' | 'line';
  stacked?: boolean;
  title: string;
  series: ChartSeries[];
  /** Top-left cell and size in columns/rows (anchored to cells). */
  at: { col: number; row: number };
  span: { cols: number; rows: number };
  numFmt?: string;
  labels?: boolean;
  legend?: boolean;
}

export interface SheetSpec {
  name: string;
  rows: CellInput[][];
  /** Column widths in characters, by column index. */
  widths?: number[];
  /** Freeze the first N rows. */
  freezeRows?: number;
  merges?: string[];
  /** Row heights in points, by row index. */
  heights?: Record<number, number>;
  tab?: string;
  gridlines?: boolean;
  /** Print: one page wide, in landscape when the sheet is wide. */
  landscape?: boolean;
  dataBars?: { ref: string; color: string }[];
  charts?: ChartSpec[];
}

const NUMFMT: Record<Fmt, { id: number; code?: string }> = {
  text: { id: 49 },
  int: { id: 164, code: '#,##0;(#,##0);"-"' },
  money: { id: 165, code: '#,##0;(#,##0);"-"' },
  pct: { id: 166, code: '0.0%;(0.0%);"-"' },
  dec2: { id: 167, code: '#,##0.00;(#,##0.00);"-"' },
  dec4: { id: 168, code: '0.0000' },
  year: { id: 1 },
};

/** Text colours by role (financial-model convention): inputs blue, formulas black, links green, app results grey. */
const ROLE_FONT: Record<Role, { color: string; bold?: boolean; italic?: boolean; size?: number }> = {
  title: { color: '1E3A8A', bold: true, size: 16 },
  header: { color: 'FFFFFF', bold: true },
  label: { color: '1F2937' },
  input: { color: '0000FF' },
  formula: { color: '000000' },
  link: { color: '008000' },
  key: { color: '0000FF', bold: true },
  engine: { color: '595959', italic: true },
  note: { color: '595959' },
  check: { color: '008000', bold: true },
  text: { color: '1F2937' },
};
const ROLE_FILL: Partial<Record<Role, string>> = { header: '1E3A8A', key: 'FFFF00' };

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function colName(i: number): string {
  let n = i + 1;
  let s = '';
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}
export const ref = (col: number, row: number) => `${colName(col)}${row + 1}`;
/** A cross-sheet absolute reference: 'Sheet'!$B$3. */
export const xref = (sheet: string, col: number, row: number) => `'${sheet.replace(/'/g, "''")}'!$${colName(col)}$${row + 1}`;
/** A cross-sheet absolute range: 'Sheet'!$A$2:$A$5. */
export const xrange = (sheet: string, c1: number, r1: number, c2: number, r2: number) =>
  `'${sheet.replace(/'/g, "''")}'!$${colName(c1)}$${r1 + 1}:$${colName(c2)}$${r2 + 1}`;

class Styles {
  private fonts: string[] = [];
  private fills: string[] = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'];
  private borders: string[] = [
    '<border><left/><right/><top/><bottom/><diagonal/></border>',
    '<border><left/><right/><top/><bottom style="thin"><color rgb="FF9CA3AF"/></bottom><diagonal/></border>',
    '<border><left style="thin"><color rgb="FFD5DEEA"/></left><right style="thin"><color rgb="FFD5DEEA"/></right><top style="thin"><color rgb="FFD5DEEA"/></top><bottom style="thin"><color rgb="FFD5DEEA"/></bottom><diagonal/></border>',
  ];
  private xfs: string[] = [];
  private index = new Map<string, number>();
  constructor() {
    this.get({ role: 'text' });
  }
  private font(color: string, bold: boolean, italic: boolean, size: number): number {
    const xml = `<font>${bold ? '<b/>' : ''}${italic ? '<i/>' : ''}<sz val="${size}"/><color rgb="FF${color}"/><name val="Arial"/><family val="2"/></font>`;
    let i = this.fonts.indexOf(xml);
    if (i < 0) i = this.fonts.push(xml) - 1;
    return i;
  }
  private fill(color: string | undefined): number {
    if (!color) return 0;
    const xml = `<fill><patternFill patternType="solid"><fgColor rgb="FF${color}"/><bgColor indexed="64"/></patternFill></fill>`;
    let i = this.fills.indexOf(xml);
    if (i < 0) i = this.fills.push(xml) - 1;
    return i;
  }
  get(c: Omit<CellSpec, 'v' | 'f'>): number {
    const role = c.role ?? 'text';
    const fmt = c.fmt ?? (role === 'note' || role === 'label' || role === 'title' || role === 'header' || role === 'text' ? 'text' : 'money');
    const rf = ROLE_FONT[role];
    const color = c.color ?? rf.color;
    const bold = !!(c.bold || rf.bold);
    const italic = !!rf.italic;
    const size = c.size ?? rf.size ?? 10;
    const fill = c.fill ?? ROLE_FILL[role];
    const border = c.border === 'box' ? 2 : c.border === 'bottom' || (c.border === undefined && role === 'header') ? 1 : 0;
    const h = c.align === 'center' ? 'center' : c.align === 'end' ? 'left' : 'right';
    const key = [role, fmt, color, bold, italic, size, fill ?? '', border, h, c.valign ?? 'top', !!c.wrap].join('|');
    const hit = this.index.get(key);
    if (hit !== undefined) return hit;
    const align = `<alignment horizontal="${h}" vertical="${c.valign === 'center' ? 'center' : 'top'}" readingOrder="2"${c.wrap ? ' wrapText="1"' : ''}/>`;
    const xf = `<xf numFmtId="${NUMFMT[fmt].id}" fontId="${this.font(color, bold, italic, size)}" fillId="${this.fill(fill)}" borderId="${border}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">${align}</xf>`;
    const i = this.xfs.push(xf) - 1;
    this.index.set(key, i);
    return i;
  }
  xml(): string {
    const fmts = Object.values(NUMFMT).filter((x) => x.code);
    return (
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      `<numFmts count="${fmts.length}">${fmts.map((x) => `<numFmt numFmtId="${x.id}" formatCode="${esc(x.code!)}"/>`).join('')}</numFmts>` +
      `<fonts count="${this.fonts.length}">${this.fonts.join('')}</fonts>` +
      `<fills count="${this.fills.length}">${this.fills.join('')}</fills>` +
      `<borders count="${this.borders.length}">${this.borders.join('')}</borders>` +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      `<cellXfs count="${this.xfs.length}">${this.xfs.join('')}</cellXfs>` +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
      '</styleSheet>'
    );
  }
}

const norm = (c: CellInput): CellSpec | null => {
  if (c === null || c === undefined) return null;
  if (typeof c === 'number' || typeof c === 'string') return { v: c };
  return c;
};

function sheetXml(s: SheetSpec, styles: Styles, drawingRid: string | null): string {
  const rows = s.rows
    .map((row, r) => {
      const cells = row
        .map((raw, c) => {
          const cell = norm(raw);
          if (!cell) return '';
          const at = ref(c, r);
          const st = styles.get({ ...cell, role: cell.role ?? (typeof cell.v === 'number' ? 'formula' : 'text') });
          if (cell.f) {
            const v = cell.v;
            if (typeof v === 'string') return `<c r="${at}" s="${st}" t="str"><f>${esc(cell.f)}</f><v>${esc(v)}</v></c>`;
            return `<c r="${at}" s="${st}"><f>${esc(cell.f)}</f>${typeof v === 'number' && Number.isFinite(v) ? `<v>${v}</v>` : ''}</c>`;
          }
          if (typeof cell.v === 'number') return Number.isFinite(cell.v) ? `<c r="${at}" s="${st}"><v>${cell.v}</v></c>` : `<c r="${at}" s="${st}"/>`;
          if (typeof cell.v === 'string') return `<c r="${at}" s="${st}" t="inlineStr"><is><t xml:space="preserve">${esc(cell.v)}</t></is></c>`;
          return `<c r="${at}" s="${st}"/>`;
        })
        .join('');
      const ht = s.heights?.[r];
      if (!cells && ht === undefined) return '';
      return `<row r="${r + 1}"${ht !== undefined ? ` ht="${ht}" customHeight="1"` : ''}>${cells}</row>`;
    })
    .join('');
  const cols = (s.widths ?? []).map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('');
  const pane = s.freezeRows
    ? `<pane ySplit="${s.freezeRows}" topLeftCell="A${s.freezeRows + 1}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A${s.freezeRows + 1}" sqref="A${s.freezeRows + 1}"/>`
    : '';
  const merges = s.merges?.length ? `<mergeCells count="${s.merges.length}">${s.merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : '';
  const cf = (s.dataBars ?? [])
    .map(
      (d, i) =>
        `<conditionalFormatting sqref="${d.ref}"><cfRule type="dataBar" priority="${i + 1}"><dataBar><cfvo type="min"/><cfvo type="max"/><color rgb="FF${d.color}"/></dataBar></cfRule></conditionalFormatting>`,
    )
    .join('');
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    `<sheetPr>${s.tab ? `<tabColor rgb="FF${s.tab}"/>` : ''}<pageSetUpPr fitToPage="1"/></sheetPr>` +
    `<sheetViews><sheetView rightToLeft="1"${s.gridlines === false ? ' showGridLines="0"' : ''} workbookViewId="0">${pane}</sheetView></sheetViews>` +
    '<sheetFormatPr defaultRowHeight="15"/>' +
    (cols ? `<cols>${cols}</cols>` : '') +
    `<sheetData>${rows}</sheetData>` +
    merges +
    cf +
    '<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/>' +
    `<pageSetup paperSize="9" orientation="${s.landscape ? 'landscape' : 'portrait'}" fitToWidth="1" fitToHeight="0"/>` +
    (drawingRid ? `<drawing r:id="${drawingRid}"/>` : '') +
    '</worksheet>'
  );
}

// ---------- Charts (DrawingML) ----------
const NS_C = 'http://schemas.openxmlformats.org/drawingml/2006/chart';
const NS_A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
const txt = (size: number, bold: boolean) =>
  `<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="${size}" b="${bold ? 1 : 0}"><a:solidFill><a:srgbClr val="1F2937"/></a:solidFill><a:latin typeface="Arial"/><a:cs typeface="Arial"/></a:defRPr></a:pPr><a:endParaRPr lang="he-IL"/></a:p></c:txPr>`;
const solid = (c: string) => `<c:spPr><a:solidFill><a:srgbClr val="${c}"/></a:solidFill></c:spPr>`;
const strCache = (f: string, xs: string[]) =>
  `<c:strRef><c:f>${esc(f)}</c:f><c:strCache><c:ptCount val="${xs.length}"/>${xs.map((x, i) => `<c:pt idx="${i}"><c:v>${esc(x)}</c:v></c:pt>`).join('')}</c:strCache></c:strRef>`;
const numCache = (f: string, xs: number[], fmt: string) =>
  `<c:numRef><c:f>${esc(f)}</c:f><c:numCache><c:formatCode>${esc(fmt)}</c:formatCode><c:ptCount val="${xs.length}"/>${xs.map((x, i) => (Number.isFinite(x) ? `<c:pt idx="${i}"><c:v>${x}</c:v></c:pt>` : '')).join('')}</c:numCache></c:numRef>`;
const dLbls = (show: boolean, fmt: string, pct = false) =>
  show
    ? `<c:dLbls><c:numFmt formatCode="${esc(fmt)}" sourceLinked="0"/><c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr>${txt(900, true)}<c:showLegendKey val="0"/><c:showVal val="${pct ? 0 : 1}"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="${pct ? 1 : 0}"/><c:showBubbleSize val="0"/></c:dLbls>`
    : '';

function chartXml(ch: ChartSpec): string {
  const fmt = ch.numFmt ?? '#,##0';
  const title = `<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1200" b="1"><a:solidFill><a:srgbClr val="1E3A8A"/></a:solidFill><a:latin typeface="Arial"/><a:cs typeface="Arial"/></a:defRPr></a:pPr><a:r><a:rPr lang="he-IL" sz="1200" b="1"><a:solidFill><a:srgbClr val="1E3A8A"/></a:solidFill><a:latin typeface="Arial"/><a:cs typeface="Arial"/></a:rPr><a:t>${esc(ch.title)}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title>`;
  const ser = (s: ChartSeries, i: number, kind: 'bar' | 'pie' | 'line') => {
    const pts = (s.pointColors ?? []).map((c, k) => `<c:dPt><c:idx val="${k}"/>${kind === 'bar' ? '<c:invertIfNegative val="0"/>' : ''}${kind === 'pie' ? '<c:bubble3D val="0"/>' : ''}${solid(c)}</c:dPt>`).join('');
    const tx = `<c:tx><c:v>${esc(s.name)}</c:v></c:tx>`;
    const sp =
      kind === 'line'
        ? `<c:spPr><a:ln w="28575" cap="rnd"><a:solidFill><a:srgbClr val="${s.color ?? '257DE0'}"/></a:solidFill><a:round/></a:ln></c:spPr><c:marker><c:symbol val="circle"/><c:size val="6"/>${solid(s.color ?? '257DE0')}</c:marker>`
        : s.color
          ? solid(s.color)
          : '';
    const inv = kind === 'bar' ? '<c:invertIfNegative val="0"/>' : '';
    // Labels hide zeros (an empty third format section) so empty stages and options don't clutter the chart.
    const labelFmt = kind === 'pie' ? fmt : `${fmt};-${fmt};;`;
    return `<c:ser><c:idx val="${i}"/><c:order val="${i}"/>${tx}${sp}${inv}${pts}${dLbls(ch.labels !== false, labelFmt, kind === 'pie')}<c:cat>${strCache(s.catRef, s.cats)}</c:cat><c:val>${numCache(s.valRef, s.vals, fmt)}</c:val>${kind === 'line' ? '<c:smooth val="0"/>' : ''}</c:ser>`;
  };
  const axes = (horizontal: boolean) =>
    `<c:catAx><c:axId val="111"/><c:scaling><c:orientation val="${horizontal ? 'maxMin' : 'minMax'}"/></c:scaling><c:delete val="0"/><c:axPos val="${horizontal ? 'r' : 'b'}"/><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:spPr><a:ln w="9525"><a:solidFill><a:srgbClr val="C3CAD5"/></a:solidFill></a:ln></c:spPr>${txt(900, false)}<c:crossAx val="222"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx>` +
    `<c:valAx><c:axId val="222"/><c:scaling><c:orientation val="${horizontal ? 'maxMin' : 'minMax'}"/></c:scaling><c:delete val="0"/><c:axPos val="${horizontal ? 't' : 'l'}"/><c:majorGridlines><c:spPr><a:ln w="6350"><a:solidFill><a:srgbClr val="E8ECF2"/></a:solidFill></a:ln></c:spPr></c:majorGridlines><c:numFmt formatCode="${esc(fmt)}" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:spPr><a:ln><a:noFill/></a:ln></c:spPr>${txt(900, false)}<c:crossAx val="111"/><c:crosses val="${horizontal ? 'max' : 'autoZero'}"/><c:crossBetween val="between"/></c:valAx>`;
  let plot: string;
  if (ch.type === 'doughnut') {
    plot = `<c:doughnutChart><c:varyColors val="1"/>${ch.series.map((s, i) => ser(s, i, 'pie')).join('')}<c:firstSliceAng val="0"/><c:holeSize val="55"/></c:doughnutChart>`;
  } else if (ch.type === 'line') {
    plot = `<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>${ch.series.map((s, i) => ser(s, i, 'line')).join('')}<c:marker val="1"/><c:axId val="111"/><c:axId val="222"/></c:lineChart>${axes(false)}`;
  } else {
    const horizontal = ch.type === 'bar';
    plot =
      `<c:barChart><c:barDir val="${horizontal ? 'bar' : 'col'}"/><c:grouping val="${ch.stacked ? 'stacked' : 'clustered'}"/><c:varyColors val="0"/>` +
      ch.series.map((s, i) => ser(s, i, 'bar')).join('') +
      `<c:gapWidth val="60"/>${ch.stacked ? '<c:overlap val="100"/>' : ''}<c:axId val="111"/><c:axId val="222"/></c:barChart>${axes(horizontal)}`;
  }
  const legend = ch.legend === false ? '' : `<c:legend><c:legendPos val="b"/><c:overlay val="0"/>${txt(900, false)}</c:legend>`;
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    `<c:chartSpace xmlns:c="${NS_C}" xmlns:a="${NS_A}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
    '<c:lang val="he-IL"/><c:roundedCorners val="0"/>' +
    `<c:chart>${title}<c:autoTitleDeleted val="0"/><c:plotArea><c:layout/>${plot}<c:spPr><a:noFill/></c:spPr></c:plotArea>${legend}<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart>` +
    '<c:spPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:ln w="9525"><a:solidFill><a:srgbClr val="E6EAF1"/></a:solidFill></a:ln></c:spPr>' +
    txt(1000, false) +
    '</c:chartSpace>'
  );
}

function drawingXml(charts: ChartSpec[], firstId: number): string {
  const anchors = charts
    .map(
      (ch, i) =>
        `<xdr:twoCellAnchor editAs="oneCell"><xdr:from><xdr:col>${ch.at.col}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${ch.at.row}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from>` +
        `<xdr:to><xdr:col>${ch.at.col + ch.span.cols}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${ch.at.row + ch.span.rows}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to>` +
        `<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${firstId + i}" name="${esc(ch.title)}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm>` +
        `<a:graphic><a:graphicData uri="${NS_C}"><c:chart xmlns:c="${NS_C}" r:id="rId${i + 1}"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>`,
    )
    .join('');
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    `<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="${NS_A}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${anchors}</xdr:wsDr>`
  );
}

const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const rels = (items: { id: string; type: string; target: string }[]) =>
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
  items.map((x) => `<Relationship Id="${x.id}" Type="${x.type}" Target="${x.target}"/>`).join('') +
  '</Relationships>';

export function writeXlsx(sheets: SheetSpec[], meta: { title: string; created: string; creator?: string }): Uint8Array {
  const styles = new Styles();
  const files: Record<string, Uint8Array> = {};
  const overrides: string[] = [];
  let chartNo = 0;
  let drawingNo = 0;
  sheets.forEach((s, i) => {
    const charts = s.charts ?? [];
    let drawingRid: string | null = null;
    if (charts.length) {
      drawingNo += 1;
      drawingRid = 'rId1';
      const d = drawingNo;
      files[`xl/worksheets/_rels/sheet${i + 1}.xml.rels`] = strToU8(rels([{ id: 'rId1', type: `${REL}/drawing`, target: `../drawings/drawing${d}.xml` }]));
      const chartRels: { id: string; type: string; target: string }[] = [];
      charts.forEach((ch, k) => {
        chartNo += 1;
        files[`xl/charts/chart${chartNo}.xml`] = strToU8(chartXml(ch));
        overrides.push(`<Override PartName="/xl/charts/chart${chartNo}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>`);
        chartRels.push({ id: `rId${k + 1}`, type: `${REL}/chart`, target: `../charts/chart${chartNo}.xml` });
      });
      files[`xl/drawings/drawing${d}.xml`] = strToU8(drawingXml(charts, 2));
      files[`xl/drawings/_rels/drawing${d}.xml.rels`] = strToU8(rels(chartRels));
      overrides.push(`<Override PartName="/xl/drawings/drawing${d}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`);
    }
    files[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(sheetXml(s, styles, drawingRid));
  });
  files['[Content_Types].xml'] = strToU8(
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
      sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('') +
      overrides.join('') +
      '</Types>',
  );
  files['_rels/.rels'] = strToU8(
    rels([
      { id: 'rId1', type: `${REL}/officeDocument`, target: 'xl/workbook.xml' },
      { id: 'rId2', type: 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties', target: 'docProps/core.xml' },
    ]),
  );
  files['docProps/core.xml'] = strToU8(
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
      `<dc:title>${esc(meta.title)}</dc:title>${meta.creator ? `<dc:creator>${esc(meta.creator)}</dc:creator>` : ''}<dcterms:created xsi:type="dcterms:W3CDTF">${esc(meta.created)}</dcterms:created>` +
      '</cp:coreProperties>',
  );
  files['xl/workbook.xml'] = strToU8(
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${REL}">` +
      '<bookViews><workbookView/></bookViews>' +
      `<sheets>${sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>` +
      '<calcPr calcId="191029" fullCalcOnLoad="1"/>' +
      '</workbook>',
  );
  files['xl/_rels/workbook.xml.rels'] = strToU8(
    rels([
      ...sheets.map((_, i) => ({ id: `rId${i + 1}`, type: `${REL}/worksheet`, target: `worksheets/sheet${i + 1}.xml` })),
      { id: `rId${sheets.length + 1}`, type: `${REL}/styles`, target: 'styles.xml' },
    ]),
  );
  // Styles last: the registry fills up while the sheets are written.
  files['xl/styles.xml'] = strToU8(styles.xml());
  return zipSync(files, { level: 6 });
}
