/**
 * A minimal .xlsx writer (SpreadsheetML + zip), enough for the analysis export: right-to-left sheets, Arial, styles by
 * role (input / formula / link / key assumption / app result / note), number formats, column widths, frozen header
 * rows, formulas with their cached values (so previewers that do not recalculate still show the numbers; Excel also
 * recalculates on open). Pure: returns the file bytes. No network, no eval.
 */
import { zipSync, strToU8 } from 'fflate';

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
}
export type CellInput = CellSpec | number | string | null | undefined;

export interface SheetSpec {
  name: string;
  rows: CellInput[][];
  /** Column widths in characters, by column index. */
  widths?: number[];
  /** Freeze the first N rows. */
  freezeRows?: number;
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
  title: { color: 'FF1E3A8A', bold: true, size: 14 },
  header: { color: 'FF000000', bold: true },
  label: { color: 'FF000000' },
  input: { color: 'FF0000FF' },
  formula: { color: 'FF000000' },
  link: { color: 'FF008000' },
  key: { color: 'FF0000FF', bold: true },
  engine: { color: 'FF595959', italic: true },
  note: { color: 'FF595959' },
  check: { color: 'FF008000', bold: true },
  text: { color: 'FF000000' },
};
const ROLE_FILL: Partial<Record<Role, string>> = { header: 'FFE7ECF3', key: 'FFFFFF00' };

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

class Styles {
  private fonts: string[] = [];
  private fills: string[] = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'];
  private xfs: string[] = [];
  private index = new Map<string, number>();
  constructor() {
    this.get({ role: 'text' });
  }
  private font(role: Role, bold: boolean): number {
    const r = ROLE_FONT[role];
    const xml = `<font>${bold || r.bold ? '<b/>' : ''}${r.italic ? '<i/>' : ''}<sz val="${r.size ?? 10}"/><color rgb="${r.color}"/><name val="Arial"/><family val="2"/></font>`;
    let i = this.fonts.indexOf(xml);
    if (i < 0) i = this.fonts.push(xml) - 1;
    return i;
  }
  private fill(role: Role): number {
    const c = ROLE_FILL[role];
    if (!c) return 0;
    const xml = `<fill><patternFill patternType="solid"><fgColor rgb="${c}"/><bgColor indexed="64"/></patternFill></fill>`;
    let i = this.fills.indexOf(xml);
    if (i < 0) i = this.fills.push(xml) - 1;
    return i;
  }
  get(c: { role?: Role; fmt?: Fmt; bold?: boolean; wrap?: boolean }): number {
    const role = c.role ?? 'text';
    const fmt = c.fmt ?? (role === 'note' || role === 'label' || role === 'title' || role === 'header' || role === 'text' ? 'text' : 'money');
    const key = `${role}|${fmt}|${!!c.bold}|${!!c.wrap}`;
    const hit = this.index.get(key);
    if (hit !== undefined) return hit;
    const font = this.font(role, !!c.bold);
    const fill = this.fill(role);
    const border = role === 'header' ? 1 : 0;
    const align = `<alignment horizontal="right" vertical="top" readingOrder="2"${c.wrap ? ' wrapText="1"' : ''}/>`;
    const xf = `<xf numFmtId="${NUMFMT[fmt].id}" fontId="${font}" fillId="${fill}" borderId="${border}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">${align}</xf>`;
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
      '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color rgb="FF9CA3AF"/></bottom><diagonal/></border></borders>' +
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

function sheetXml(s: SheetSpec, styles: Styles): string {
  const rows = s.rows
    .map((row, r) => {
      const cells = row
        .map((raw, c) => {
          const cell = norm(raw);
          if (!cell) return '';
          const at = ref(c, r);
          const st = styles.get({ role: cell.role ?? (typeof cell.v === 'number' ? 'formula' : 'text'), fmt: cell.fmt, bold: cell.bold, wrap: cell.wrap });
          if (cell.f) {
            const v = cell.v;
            if (typeof v === 'string') return `<c r="${at}" s="${st}" t="str"><f>${esc(cell.f)}</f><v>${esc(v)}</v></c>`;
            return `<c r="${at}" s="${st}"><f>${esc(cell.f)}</f>${typeof v === 'number' && Number.isFinite(v) ? `<v>${v}</v>` : ''}</c>`;
          }
          if (typeof cell.v === 'number') return Number.isFinite(cell.v) ? `<c r="${at}" s="${st}"><v>${cell.v}</v></c>` : '';
          if (typeof cell.v === 'string') return `<c r="${at}" s="${st}" t="inlineStr"><is><t xml:space="preserve">${esc(cell.v)}</t></is></c>`;
          return `<c r="${at}" s="${st}"/>`;
        })
        .join('');
      return cells ? `<row r="${r + 1}">${cells}</row>` : '';
    })
    .join('');
  const cols = (s.widths ?? []).map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('');
  const pane = s.freezeRows
    ? `<pane ySplit="${s.freezeRows}" topLeftCell="A${s.freezeRows + 1}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A${s.freezeRows + 1}" sqref="A${s.freezeRows + 1}"/>`
    : '';
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    `<sheetViews><sheetView rightToLeft="1" workbookViewId="0">${pane}</sheetView></sheetViews>` +
    '<sheetFormatPr defaultRowHeight="15"/>' +
    (cols ? `<cols>${cols}</cols>` : '') +
    `<sheetData>${rows}</sheetData>` +
    '</worksheet>'
  );
}

export function writeXlsx(sheets: SheetSpec[], meta: { title: string; created: string }): Uint8Array {
  const styles = new Styles();
  const sheetFiles = sheets.map((s) => sheetXml(s, styles));
  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
        '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
        sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('') +
        '</Types>',
    ),
    '_rels/.rels': strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
        '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
        '</Relationships>',
    ),
    'docProps/core.xml': strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
        `<dc:title>${esc(meta.title)}</dc:title><dcterms:created xsi:type="dcterms:W3CDTF">${esc(meta.created)}</dcterms:created>` +
        '</cp:coreProperties>',
    ),
    'xl/workbook.xml': strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
        '<bookViews><workbookView/></bookViews>' +
        `<sheets>${sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>` +
        '<calcPr calcId="191029" fullCalcOnLoad="1"/>' +
        '</workbook>',
    ),
    'xl/_rels/workbook.xml.rels': strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('') +
        `<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
        '</Relationships>',
    ),
  };
  sheetFiles.forEach((x, i) => (files[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(x)));
  // Styles last: the registry fills up while the sheets are written.
  files['xl/styles.xml'] = strToU8(styles.xml());
  return zipSync(files, { level: 6 });
}
