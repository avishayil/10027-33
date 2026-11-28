/**
 * The analysis as an Excel workbook (rc.5): the household's inputs, the assumptions with their sources, the consumer
 * price index, the formulas (rights, levy, mortgage capacity, construction quote, capital-gains tax on the real gain,
 * the delivery position) and the results of every route, with each top route's cash flow by month.
 *
 * Inputs are blue, formulas black, links to another sheet green, key assumptions on yellow, and results that come
 * from the app's month-by-month simulation (not recalculated by Excel) grey italic. Each formula also carries the
 * value the app computed, and a "בדיקה" (check) cell shows its difference from the app's own result — 0 when the
 * sheet reproduces the app. Pure: builds the bytes, sends nothing.
 */
import { CPI_DEC_CHANGES, CPI_FIRST_YEAR, CPI_SOURCE, CPI_YEAR_TO_DATE } from '../data/cpi';
import { getLot, getVersion, PARCEL } from '../data/parcel33';
import { AUTHOR_EN, CREDIT_TEXT } from '../content/credit';
import { approvalMonth, permitMonth } from '../domain/construction';
import { mortgageCapacity } from '../domain/mortgage';
import { rightsAllocation } from '../domain/rightsAllocation';
import type { CommercialTerms, DecisionResult, LedgerEntry, ProjectConfig, StrategyResult, UserProfile } from '../domain/types';
import { FEASIBILITY_LABELS, GOAL_LABELS, RISK_LABELS, riskLevel, strategyTitle } from '../optimizer/explain';
import { FAMILY_LABELS, FAMILY_OF, priorityRoutes } from '../optimizer/families';
import { giveGet } from '../optimizer/visuals';
import { ref, writeXlsx, xrange, xref, type CellInput, type CellSpec, type ChartSpec, type Fmt, type SheetSpec } from './xlsxWriter';

export interface ExportInput {
  result: DecisionResult;
  profile: UserProfile;
  terms: CommercialTerms;
  config: ProjectConfig;
  /** The analysis snapshot id and time (printed on the first sheet). */
  id: string;
  computedAt: string;
  build: string;
  /** "yes" | "no" | "replacement" | "unknown". */
  soleHome: string;
}

const S = {
  readme: 'קרא אותי',
  inputs: 'קלטים',
  assumptions: 'הנחות',
  cpi: 'מדד',
  calc: 'חישובים',
  tax: 'מס שבח',
  routes: 'מסלולים',
} as const;

const inp = (v: number | string | null, fmt?: Fmt): CellSpec => ({ v, role: 'input', fmt });
const key = (v: number | string | null, fmt?: Fmt): CellSpec => ({ v, role: 'key', fmt });
const eng = (v: number | string | null, fmt?: Fmt): CellSpec => ({ v, role: 'engine', fmt });
const fx = (f: string, v: number | string | null, fmt?: Fmt, bold?: boolean): CellSpec => ({ f, v, role: 'formula', fmt, bold });
const link = (f: string, v: number | string | null, fmt?: Fmt): CellSpec => ({ f, v, role: 'link', fmt });
const check = (f: string, v: number): CellSpec => ({ f, v, role: 'check', fmt: 'dec2' });
const lab = (v: string, bold = false): CellSpec => ({ v, role: 'label', bold });
const head = (...xs: string[]): CellSpec[] => xs.map((v) => ({ v, role: 'header' }));
const note = (v: string): CellSpec => ({ v, role: 'note', wrap: true });

/** A sheet built row by row, with named value cells (column B unless given) for cross-references. */
class Sheet {
  rows: CellInput[][] = [];
  merges: string[] = [];
  heights: Record<number, number> = {};
  charts: ChartSpec[] = [];
  dataBars: { ref: string; color: string }[] = [];
  gridlines = true;
  private names = new Map<string, { col: number; row: number }>();
  constructor(
    readonly name: string,
    readonly tab?: string,
  ) {}
  /** Put a cell at (col, row), growing the grid as needed. */
  put(col: number, row: number, cell: CellInput) {
    while (this.rows.length <= row) this.rows.push([]);
    const r = this.rows[row];
    while (r.length < col) r.push(null);
    r[col] = cell;
  }
  merge(c1: number, r1: number, c2: number, r2: number) {
    if (c1 !== c2 || r1 !== r2) this.merges.push(`${ref(c1, r1)}:${ref(c2, r2)}`);
  }
  add(cells: CellInput[], name?: string, col = 1): number {
    const row = this.rows.push(cells) - 1;
    if (name) this.names.set(name, { col, row });
    return row;
  }
  /** Absolute reference to a named cell, from another sheet. */
  x(name: string): string {
    const n = this.names.get(name);
    if (!n) throw new Error(`no cell ${name} on ${this.name}`);
    return xref(this.name, n.col, n.row);
  }
  /** Reference to a named cell on this sheet. */
  r(name: string): string {
    const n = this.names.get(name)!;
    return `$${ref(n.col, n.row).replace(/(\d+)$/, '$$$1')}`;
  }
  spec(widths: number[], freezeRows?: number): SheetSpec {
    const wide = widths.reduce((a, b) => a + b, 0) > 110;
    return { name: this.name, rows: this.rows, widths, freezeRows, merges: this.merges, heights: this.heights, charts: this.charts, dataBars: this.dataBars, tab: this.tab, gridlines: this.gridlines, landscape: wide };
  }
}

const PAYER: Record<string, string> = { owner: 'אתם', developer: 'היזם', buyer: 'הקונה', seller: 'המוכר' };
const SOLE: Record<string, string> = { yes: 'כן, דירה יחידה', no: 'לא, יש דירה נוספת', replacement: 'תחליף את הדירה הנוכחית', unknown: 'לא ידוע' };

export function buildWorkbook(x: ExportInput): Uint8Array {
  const { result, profile, terms, config } = x;
  const info = result.rights;
  const lot = getLot(config.rights.tableVersion, info.lotId);
  const version = getVersion(config.rights.tableVersion);
  const R = info.apartmentEquivalents;
  const c = terms.combinationPct;

  // ---------- Inputs ----------
  const I = new Sheet(S.inputs, '257DE0');
  I.add([{ v: 'הקלטים שלכם', role: 'title' }]);
  I.add([note('ערכים בכחול: אפשר לשנות אותם, והנוסחאות בגיליונות האחרים יתעדכנו. תוצאות הסימולציה (באפור נטוי) לא מתעדכנות — הן מהאפליקציה.')]);
  I.add(head('נתון', 'ערך', 'הערה'));
  I.add([lab('שטח הקרקע בחלקה המקורית (מ״ר)'), inp(info.landAreaSqm, 'dec2')], 'area');
  I.add([lab('מגרש'), inp(info.lotId, 'text'), note(info.lotAssumed ? 'לא נבחר — מחושב לפי מגרש ברירת המחדל' : '')], 'lot');
  I.add([lab('הון עצמי (₪)'), inp(profile.availableCapital ?? null, 'money'), note(profile.availableCapital === null ? 'לא ידוע' : '')], 'capital');
  I.add([lab('החזר חודשי אפשרי (₪)'), inp(profile.maxMonthlyRepayment ?? null, 'money'), note(profile.maxMonthlyRepayment === null ? 'לא ידוע' : profile.maxMonthlyRepayment === 0 ? 'בלי משכנתא' : '')], 'monthly');
  I.add([lab('מה חשוב לכם'), inp(GOAL_LABELS[profile.goal], 'text')]);
  I.add([lab('דירה יחידה?'), inp(SOLE[x.soleHome] ?? 'לא ידוע', 'text')]);
  I.add([lab('מחיר רכישת הקרקע (₪, סה״כ)'), inp(typeof profile.acquisitionBasis === 'number' ? profile.acquisitionBasis : null, 'money'), note(typeof profile.acquisitionBasis === 'number' ? '' : 'לא ידוע — מס השבח לפי תרחיש מחיר אפס')], 'basis');
  I.add([lab('שנת הרכישה'), inp(typeof profile.acquisitionYear === 'number' ? profile.acquisitionYear : null, 'year'), note('ריק = בלי הצמדה למדד')], 'year');
  I.add([lab('אחוז קומבינציה'), key(c, 'pct')], 'pct');
  I.add([lab('רווח יזמי על שירותי בנייה'), inp(terms.developerMarkup, 'pct')], 'markup');
  I.add([lab('הסדר המסים'), inp(config.commercial.taxArrangement === 'gross' ? 'עסקת ברוטו (כל המסים עליכם)' : config.commercial.taxArrangement, 'text')]);

  // ---------- Assumptions ----------
  const A = new Sheet(S.assumptions, 'F2A600');
  A.add([{ v: 'הנחות החישוב', role: 'title' }]);
  A.add([note('כל מספר עם מקור. על רקע צהוב — ההנחות שהכי משפיעות על התוצאה.')]);
  A.add(head('הנחה', 'ערך', 'יחידה', 'מקור / מעמד'));
  const m = config.market;
  const t = config.taxation;
  const fin = config.financing;
  A.add([lab('גודל דירה סטנדרטית'), inp(config.construction.apartmentSizeSqm, 'int'), 'מ״ר', note('הנחת המודל')], 'aptSize');
  A.add([lab('שווי דירה חדשה למ״ר'), key(m.apartmentValuePerSqm, 'money'), '₪ למ״ר', note('מדווח — עסקאות השוואה בחדרה')], 'aptValue');
  A.add([lab('עלות בנייה למ״ר (לפני מע״מ ורווח)'), key(config.construction.costPerSqm, 'money'), '₪ למ״ר', note('הנחה — סקר עלויות בנייה')], 'cost');
  A.add([lab('רווח קבלני רגיל (לשווי השירותים למס)'), inp(config.commercial.contractorProfitRate, 'pct'), '', note('הוראת ביצוע 23/98: 15%–20%')], 'contractor');
  A.add([lab('מע״מ'), inp(t.vatRate, 'pct'), '', note('חוק')], 'vat');
  A.add([lab('שיעור היטל השבחה'), inp(t.bettermentLevyRate, 'pct'), 'מעליית השווי', note('חוק התכנון והבנייה, תוספת שלישית')], 'levyRate');
  A.add([lab('מקדם היטל (תרחיש)'), inp(t.bettermentLevyFactor, 'dec2'), '', note('1 בתרחיש הבסיס')], 'levyFactor');
  A.add([lab('שיעור מס שבח (ריאלי)'), key(t.indicativeCapitalGainsRate, 'pct'), '', note('חוק מיסוי מקרקעין, סעיף 48א(ב)')], 'cgRate');
  A.add([lab('מס על סכום אינפלציוני עד 1993'), inp(0.1, 'pct'), '', note('חוק מיסוי מקרקעין, סעיף 47')], 'pre94');
  A.add([lab('עלויות עסקה במכירה'), inp(t.saleTransactionCostRate, 'pct'), 'מהתמורה', note('הנחה (עו״ד, שמאי)')], 'costRate');
  A.add([lab('מחיר שיזם ישלם על זכויות (תרחיש)'), key(m.developerRightsSaleScenario.pricePerOriginalSqm, 'money'), '₪ למ״ר קרקע מקורי', note('לא מאומת — תרחיש, לא הצעה')], 'devPrice');
  A.add([lab('ריבית משכנתא'), inp(fin.nominalAnnualInterest, 'pct'), 'לשנה', note('מדווח — בנק ישראל')], 'rate');
  A.add([lab('תקופת משכנתא'), inp(fin.durationYears, 'int'), 'שנים', note('הנחה')], 'years');
  A.add([lab('אינפלציה צפויה'), inp(config.analysis.inflation, 'pct'), 'לשנה', note('יעד בנק ישראל')], 'inflation');
  A.add([lab('מגרש — חלק לכל 167 מ״ר'), inp(lot.sharePer167, 'dec4'), '', note(`טבלת הקצאה ${version.shortLabel}, מגרש ${lot.id} (${lot.shareLabel})`)], 'share167');
  A.add([lab('מגרש — שטח מגורים'), inp(lot.residentialArea, 'int'), 'מ״ר', note('הוראות התכנית, טבלה 5')], 'lotRes');
  A.add([lab('מגרש — יח״ד בתכנית'), inp(lot.units, 'int'), '', note('הוראות התכנית')], 'lotUnits');
  A.add([lab('מגרש — שווי במצב היוצא'), inp(lot.value, 'money'), '₪', note('טבלת האיזון')], 'lotValue');
  A.add([lab('חלקה 33 — שטח'), inp(PARCEL.area, 'int'), 'מ״ר', note('טבלת האיחוד')], 'parcelArea');
  A.add([lab('חלקה 33 — שווי במצב הנכנס'), inp(version.incomingValue, 'money'), '₪', note('טבלת האיזון (עקרונות מעודכנים)')], 'parcelIn');
  A.add([lab('חלק בסיסי בחלקה'), inp(167, 'int'), 'מ״ר', note('המכנה בטבלת ההקצאה')], 'base167');
  A.add([lab('זכויות בסימולציה המקובלת לכל 167 מ״ר'), inp(config.rights.apartmentEquivalents, 'dec2'), '', note('מוסכמה — להשוואה בלבד')], 'sim225');
  A.add([lab('חודש אישור התכנית'), inp(approvalMonth(config), 'int'), 'מהיום', note('הערכה')], 'approval');
  A.add([lab('חודש היתר הבנייה'), inp(permitMonth(config), 'int'), 'מהיום', note('הערכה')], 'permit');

  // ---------- CPI ----------
  const P = new Sheet(S.cpi, '94A3B8');
  P.add([{ v: 'מדד המחירים לצרכן', role: 'title' }]);
  P.add([note(`${CPI_SOURCE.label}. נלקח ${CPI_SOURCE.retrievedAt}. ${CPI_YEAR_TO_DATE.year}: עד ${CPI_YEAR_TO_DATE.through}. מקדם = מתחילת השנה עד היום; לרכישה באמצע השנה מחלקים בשורש של שינוי שנת הרכישה.`)]);
  P.add(head('שנה', 'שינוי (דצמבר לדצמבר)', 'מקדם מתחילת השנה עד היום'));
  const years: number[] = [];
  for (let y = CPI_FIRST_YEAR; y <= CPI_YEAR_TO_DATE.year; y += 1) years.push(y);
  const ch = (y: number) => (y === CPI_YEAR_TO_DATE.year ? CPI_YEAR_TO_DATE.change : CPI_DEC_CHANGES[y]);
  const first = P.rows.length;
  const last = first + years.length - 1;
  const cum: number[] = new Array(years.length);
  for (let i = years.length - 1; i >= 0; i -= 1) cum[i] = (1 + ch(years[i])) * (i === years.length - 1 ? 1 : cum[i + 1]);
  years.forEach((y, i) => {
    const r = first + i;
    P.add([inp(y, 'year'), inp(ch(y), 'pct'), fx(i === years.length - 1 ? `(1+B${r + 1})` : `(1+B${r + 1})*C${r + 2}`, cum[i], 'dec4')]);
  });
  const yr = `'${S.cpi}'!$A$${first + 1}:$A$${last + 1}`;
  const chg = `'${S.cpi}'!$B$${first + 1}:$B$${last + 1}`;
  const cumR = `'${S.cpi}'!$C$${first + 1}:$C$${last + 1}`;

  // ---------- Calculations: rights, levy, combination, mortgage, construction quote ----------
  const Cc = new Sheet(S.calc, '00B894');
  Cc.add([{ v: 'חישובים — זכויות, היטל, קומבינציה, משכנתא', role: 'title' }]);
  Cc.add(head('חישוב', 'ערך', 'נוסחה', 'באפליקציה', 'בדיקה'));
  const lotShare = (info.landAreaSqm / 167) * lot.sharePer167;
  const resArea = lotShare * lot.residentialArea;
  const rOfficial = resArea / config.construction.apartmentSizeSqm;
  Cc.add([lab('חלק במגרש'), fx(`${I.x('area')}/${A.x('base167')}*${A.x('share167')}`, lotShare, 'dec4'), note('שטח ÷ 167 × חלק ל-167 מ״ר'), eng(info.table.lotShare, 'dec4'), check(`B3-D3`, lotShare - info.table.lotShare)], 'lotShare');
  Cc.add([lab('שטח מגורים שלכם (מ״ר)'), fx(`${Cc.r('lotShare')}*${A.x('lotRes')}`, resArea, 'dec2'), note('חלק × שטח המגורים במגרש')], 'resArea');
  const rRow = Cc.add(
    [lab('זכויות (שוות-ערך לדירת 100 מ״ר)', true), fx(`${Cc.r('resArea')}/${A.x('aptSize')}`, rOfficial, 'dec2', true), note('שטח מגורים ÷ גודל דירה'), eng(R, 'dec2'), check('', 0)],
    'R',
  );
  Cc.rows[rRow][4] = check(`B${rRow + 1}-D${rRow + 1}`, rOfficial - R);
  const rSim = (info.landAreaSqm / 167) * config.rights.apartmentEquivalents;
  Cc.add([lab('בסימולציה המקובלת (להשוואה)'), fx(`${I.x('area')}/${A.x('base167')}*${A.x('sim225')}`, rSim, 'dec2'), note('שטח ÷ 167 × 2.25')]);
  const units = lotShare * lot.units;
  Cc.add([lab('יח״ד בטבלה'), fx(`${Cc.r('lotShare')}*${A.x('lotUnits')}`, units, 'dec2'), note('חלק × יח״ד בתכנית')]);
  const allocation = lotShare * lot.value;
  Cc.add([lab('שווי במצב היוצא (₪)'), fx(`${Cc.r('lotShare')}*${A.x('lotValue')}`, allocation, 'money'), note('חלק × שווי המגרש')], 'out');
  const incoming = (info.landAreaSqm * version.incomingValue) / PARCEL.area;
  Cc.add([lab('שווי במצב הנכנס (₪)'), fx(`${I.x('area')}*${A.x('parcelIn')}/${A.x('parcelArea')}`, incoming, 'money'), note('שטח × שווי החלקה ÷ שטח החלקה')], 'in');
  const levy = Math.max(0, allocation - incoming) * t.bettermentLevyRate * t.bettermentLevyFactor;
  const levyRow = Cc.add([lab('היטל השבחה משוער (₪)', true), fx(`MAX(0,${Cc.r('out')}-${Cc.r('in')})*${A.x('levyRate')}*${A.x('levyFactor')}`, levy, 'money', true), note('50% מעליית השווי'), eng(info.bettermentLevy * t.bettermentLevyFactor, 'money')], 'levy');
  Cc.rows[levyRow][4] = check(`B${levyRow + 1}-D${levyRow + 1}`, levy - info.bettermentLevy * t.bettermentLevyFactor);
  Cc.add([lab('היטל לכל זכות (₪)'), fx(`IF(${Cc.r('R')}>0,${Cc.r('levy')}/${Cc.r('R')},0)`, R > 0 ? levy / R : 0, 'money'), note('היטל ÷ זכויות')], 'levyPerR');
  Cc.add([lab('דירות מהקומבינציה'), fx(`${Cc.r('R')}*${I.x('pct')}`, rOfficial * c, 'dec2'), note('זכויות × אחוז')], 'combApts');
  Cc.add([lab('מזה דירות שלמות'), fx(`INT(${Cc.r('combApts')}+0.000001)`, Math.floor(rOfficial * c + 1e-6), 'int'), note('החלק השלם')]);
  const svcPerApt = config.construction.apartmentSizeSqm * config.construction.costPerSqm * (1 + config.commercial.contractorProfitRate) * (1 + t.vatRate);
  Cc.add([lab('שווי שירותי בנייה לדירה, למס (₪)'), fx(`${A.x('aptSize')}*${A.x('cost')}*(1+${A.x('contractor')})*(1+${A.x('vat')})`, svcPerApt, 'money'), note('גודל × עלות × (1+רווח קבלני) × (1+מע״מ)')], 'svc');
  const quote = config.construction.apartmentSizeSqm * config.construction.costPerSqm * (1 + terms.developerMarkup) * (1 + t.vatRate);
  Cc.add([lab('הצעת מחיר לשירותי בנייה לדירה (₪)'), fx(`${A.x('aptSize')}*${A.x('cost')}*(1+${I.x('markup')})*(1+${A.x('vat')})`, quote, 'money'), note('גודל × עלות × (1+רווח יזמי) × (1+מע״מ)')]);
  const cap = profile.maxMonthlyRepayment && profile.maxMonthlyRepayment > 0 ? mortgageCapacity(profile.maxMonthlyRepayment, fin.nominalAnnualInterest, fin.durationYears) : 0;
  Cc.add([lab('משכנתא שההחזר מספיק לה (₪)'), fx(`IF(N(${I.x('monthly')})>0,PV(${A.x('rate')}/12,${A.x('years')}*12,-${I.x('monthly')}),0)`, cap, 'money'), note('ערך נוכחי של ההחזרים')]);

  // ---------- Capital-gains tax (gross deal) ----------
  const T = new Sheet(S.tax, 'DC3C3D');
  T.add([{ v: 'מס שבח על הרווח הריאלי', role: 'title' }]);
  T.add([note('רווח ריאלי = תמורה − עלויות − היטל השבחה − מחיר הרכישה צמוד למדד. הסכום האינפלציוני פטור (עד 1993: 10%). אומדן, לא חישוב של יועץ מס (חישוב ליניארי לפני 2001, ירושה ופטורים לא מחושבים). החישוב לעסקת ברוטו.')]);
  T.add(head('שלב', 'ערך', 'נוסחה', 'באפליקציה', 'בדיקה'));
  const basis = typeof profile.acquisitionBasis === 'number' ? profile.acquisitionBasis : 0;
  const year = typeof profile.acquisitionYear === 'number' ? profile.acquisitionYear : null;
  const yIdx = year === null ? -1 : years.indexOf(Math.max(CPI_FIRST_YEAR, Math.min(CPI_YEAR_TO_DATE.year, year)));
  const factor = yIdx < 0 ? 1 : cum[yIdx] / Math.sqrt(1 + ch(years[yIdx]));
  const f1994 = cum[years.indexOf(1994)];
  const to93 = yIdx < 0 || years[yIdx] > 1993 ? 1 : factor / f1994;
  T.add([lab('מחיר רכישה (₪)'), link(`N(${I.x('basis')})`, basis, 'money'), note('מהקלטים (ריק = 0)')], 'basis');
  T.add([lab('מקדם הצמדה עד היום'), fx(`IF(N(${I.x('year')})=0,1,INDEX(${cumR},MATCH(MAX(${CPI_FIRST_YEAR},MIN(${CPI_YEAR_TO_DATE.year},${I.x('year')})),${yr},0))/SQRT(1+INDEX(${chg},MATCH(MAX(${CPI_FIRST_YEAR},MIN(${CPI_YEAR_TO_DATE.year},${I.x('year')})),${yr},0))))`, factor, 'dec4'), note('מגיליון המדד; באמצע שנת הרכישה')], 'factor');
  T.add([lab('מחיר רכישה צמוד (₪)'), fx(`${T.r('basis')}*${T.r('factor')}`, basis * factor, 'money'), note('מחיר × מקדם')], 'indexed');
  T.add([lab('מקדם עד סוף 1993'), fx(`IF(OR(N(${I.x('year')})=0,${I.x('year')}>1993),1,${T.r('factor')}/INDEX(${cumR},MATCH(1994,${yr},0)))`, to93, 'dec4'), note('רק לרכישה לפני 1994')], 'to93');
  T.add([lab('סכום אינפלציוני עד 1993 (₪)'), fx(`${T.r('basis')}*(${T.r('to93')}-1)`, basis * (to93 - 1), 'money'), note('חייב ב-10%')], 'pre');
  T.add([]);
  // Sale of all rights to the developer (S01).
  const s01 = result.results.find((r) => r.strategyType === 'S01');
  const gross = info.landAreaSqm * m.developerRightsSaleScenario.pricePerOriginalSqm;
  T.add([lab('מכירת כל הזכויות ליזם', true)]);
  T.add([lab('תמורה (₪)'), fx(`${I.x('area')}*${A.x('devPrice')}`, gross, 'money'), note('שטח × מחיר למ״ר (תרחיש)')], 'g1');
  T.add([lab('עלויות עסקה (₪)'), fx(`${T.r('g1')}*${A.x('costRate')}`, gross * t.saleTransactionCostRate, 'money')], 'c1');
  T.add([lab('היטל השבחה (₪)'), link(`${Cc.x('levy')}`, levy, 'money'), note('מגיליון החישובים')], 'l1');
  const gain1 = Math.max(0, gross - gross * t.saleTransactionCostRate - levy - basis * factor);
  T.add([lab('רווח ריאלי (₪)'), fx(`MAX(0,${T.r('g1')}-${T.r('c1')}-${T.r('l1')}-${T.r('indexed')})`, gain1, 'money')], 'gain1');
  const tax1 = gain1 * t.indicativeCapitalGainsRate + (basis > 0 ? basis * (to93 - 1) * 0.1 : 0);
  const t1 = T.add([lab('מס שבח (₪)', true), fx(`${T.r('gain1')}*${A.x('cgRate')}+IF(${T.r('basis')}>0,${T.r('pre')}*${A.x('pre94')},0)`, tax1, 'money', true), note('25% מהרווח הריאלי + 10% מהסכום האינפלציוני עד 1993'), eng(s01?.capitalGainsTaxReserve ?? null, 'money')]);
  if (s01) T.rows[t1][4] = check(`B${t1 + 1}-D${t1 + 1}`, tax1 - s01.capitalGainsTaxReserve);
  T.add([]);
  // Full combination (S02), gross: the owner pays the levy and the services VAT.
  const s02 = result.results.find((r) => r.id === 'S02');
  const services = R * c * svcPerApt;
  const ownerVat = (services * t.vatRate) / (1 + t.vatRate);
  T.add([lab('קומבינציה מלאה (עסקת ברוטו)', true)]);
  T.add([lab('שווי שירותי הבנייה שמתקבלים (₪)'), fx(`${Cc.x('R')}*${I.x('pct')}*${Cc.x('svc')}`, services, 'money'), note('זכויות × אחוז × שווי לדירה')], 'svc');
  T.add([lab('מע״מ על השירותים — עליכם (₪)'), fx(`${T.r('svc')}*${A.x('vat')}/(1+${A.x('vat')})`, ownerVat, 'money'), note('לא נכלל בתמורה למס')], 'vat');
  T.add([lab('תמורה למס (₪)'), fx(`${T.r('svc')}-${T.r('vat')}`, services - ownerVat, 'money')], 'g2');
  T.add([lab('היטל על החלק הנמכר (₪)'), fx(`${Cc.x('levy')}*(1-${I.x('pct')})`, levy * (1 - c), 'money'), note('ההיטל על החלק שנשאר לכם — עלות הדירה, מנוכה במכירתה')], 'l2');
  T.add([lab('מחיר רכישה צמוד — החלק הנמכר (₪)'), fx(`${T.r('indexed')}*(1-${I.x('pct')})`, basis * factor * (1 - c), 'money')], 'b2');
  const gain2 = Math.max(0, services - ownerVat - levy * (1 - c) - basis * factor * (1 - c));
  T.add([lab('רווח ריאלי (₪)'), fx(`MAX(0,${T.r('g2')}-${T.r('l2')}-${T.r('b2')})`, gain2, 'money')], 'gain2');
  const tax2 = gain2 * t.indicativeCapitalGainsRate + (basis > 0 ? basis * (to93 - 1) * (1 - c) * 0.1 : 0);
  const t2 = T.add([lab('מס שבח (₪)', true), fx(`${T.r('gain2')}*${A.x('cgRate')}+IF(${T.r('basis')}>0,${T.r('pre')}*(1-${I.x('pct')})*${A.x('pre94')},0)`, tax2, 'money', true), note('על החלק הנמכר (1 − אחוז)'), eng(s02?.capitalGainsTaxReserve ?? null, 'money')]);
  if (s02 && config.commercial.taxArrangement === 'gross') T.rows[t2][4] = check(`B${t2 + 1}-D${t2 + 1}`, tax2 - s02.capitalGainsTaxReserve);

  // ---------- Routes ----------
  const order = new Map(result.ranked.map((r, i) => [r.id, i]));
  const all = [...result.results].sort((a, b) => (order.get(a.id) ?? 99) - (order.get(b.id) ?? 99));
  const Rt = new Sheet(S.routes, '6A4CE2');
  Rt.add([{ v: 'כל המסלולים שנבדקו', role: 'title' }]);
  Rt.add([note('ערכים באפור נטוי — מהסימולציה החודשית של האפליקציה. ״מצב נטו (נוסחה)״ מחושב מרכיביו; ״בדיקה״ = ההפרש מתוצאת האפליקציה.')]);
  const cols = [
    'מסלול',
    'סוג עסקה',
    'התאמה',
    'תלוי במחיר לא ידוע',
    'רמת סיכון',
    'דירות שלמות',
    'כסף מכיסכם',
    'הלוואה',
    'החזר חודשי',
    'מס שבח',
    'היטל עליכם',
    'זכויות: לאן',
    'שווי הדירות',
    'שווי חלק דירה',
    'נכנס עד המסירה',
    'יוצא עד המסירה',
    'לקבל אחרי המסירה',
    'לשלם אחרי המסירה',
    'ריבית עד המסירה',
    'מצב נטו (נוסחה)',
    'מצב נטו (באפליקציה)',
    'בדיקה',
    'ערך להשוואה',
    'כסף מכיסכם בסך הכול (יוצא + לשלם אחרי + ריבית)',
  ];
  Rt.add(head(...cols));
  // Rows by result object: a conditional direction is evaluated with its financing and gets its own, labelled row.
  const routeRow = new Map<StrategyResult, number>();
  const top = priorityRoutes(result, profile.goal).slice(0, 3);
  const extra = top.filter((p) => !all.includes(p.r)).map((p) => p.r);
  for (const r of [...all, ...extra]) {
    routeRow.set(r, Rt.rows.length);
    const d = r.delivery;
    const row = Rt.rows.length + 1;
    const net = d.apartmentsValue + d.fractionValue + d.ownerCashIn - d.ownerCashOut + d.receivablesAfterDelivery - d.payablesAfterDelivery - d.interestToDelivery;
    const fam = FAMILY_OF[r.strategyType];
    const alloc = rightsAllocation(r, R)
      .parts.filter((p) => p.rights > 1e-6)
      .map((p) => `${p.label} ${p.rights.toFixed(2)}`)
      .join(' · ');
    Rt.add([
      eng(`${strategyTitle(r)}${all.includes(r) ? '' : ' — בתנאי מימון המסים (כפי שבאפליקציה)'}`, 'text'),
      eng(fam ? FAMILY_LABELS[fam] : '—', 'text'),
      eng(FEASIBILITY_LABELS[r.feasibility], 'text'),
      eng(r.priceDependency ? 'כן' : 'לא', 'text'),
      eng(RISK_LABELS[riskLevel(r).level], 'text'),
      eng(r.metrics.wholeApartments, 'int'),
      eng(r.personalCapitalRequired, 'money'),
      eng(r.mortgageRequired, 'money'),
      eng(r.monthlyRepayment, 'money'),
      eng(r.capitalGainsTaxReserve, 'money'),
      eng(r.levy.owner, 'money'),
      eng(alloc, 'text'),
      eng(d.apartmentsValue, 'money'),
      eng(d.fractionValue, 'money'),
      eng(d.ownerCashIn, 'money'),
      eng(d.ownerCashOut, 'money'),
      eng(d.receivablesAfterDelivery, 'money'),
      eng(d.payablesAfterDelivery, 'money'),
      eng(d.interestToDelivery, 'money'),
      fx(`M${row}+N${row}+O${row}-P${row}+Q${row}-R${row}-S${row}`, net, 'money'),
      eng(d.netPosition, 'money'),
      check(`T${row}-U${row}`, net - d.netPosition),
      eng(r.comparisonValue, 'money'),
      fx(`P${row}+R${row}+S${row}`, d.ownerCashOut + d.payablesAfterDelivery + d.interestToDelivery, 'money'),
    ]);
  }
  const firstRoute = 4;
  const lastRoute = 3 + all.length + extra.length;
  Rt.dataBars.push({ ref: `T${firstRoute}:T${lastRoute}`, color: '257DE0' }, { ref: `X${firstRoute}:X${lastRoute}`, color: 'F47230' }, { ref: `F${firstRoute}:F${lastRoute}`, color: '00B894' });

  // ---------- Cash flow of the top options ----------
  const flows = top.map((p, i) => flowSheet(`תזרים ${i + 1}`, p.r, i, A, config));
  const D = dashboard({ x, top, routeRow, flows, R, lotId: info.lotId });

  // ---------- Read me ----------
  const M = new Sheet(S.readme, '64748B');
  M.add([{ v: 'מימוש חכם — ייצוא החישוב', role: 'title' }]);
  M.add([lab('חושב'), x.computedAt.replace('T', ' ').slice(0, 16)]);
  M.add([lab('מזהה החישוב'), x.id]);
  M.add([lab('גרסת נתונים · בנייה'), `${config.version} · ${x.build}`]);
  M.add([note('אומדן בלבד — לא שומה, ייעוץ משפטי, ייעוץ מס או אישור בנק. החישובים לא נבדקו עדיין מקצועית.')]);
  M.add([]);
  M.add(head('צבע', 'משמעות'));
  M.add([inp('כחול', 'text'), 'קלט או הנחה — אפשר לשנות']);
  M.add([key('כחול על צהוב', 'text'), 'הנחה מרכזית — הכי משפיעה']);
  M.add([fx('"שחור"', 'שחור', 'text'), 'נוסחה']);
  M.add([link('"ירוק"', 'ירוק', 'text'), 'קישור לגיליון אחר']);
  M.add([eng('אפור נטוי', 'text'), 'תוצאה מהסימולציה החודשית של האפליקציה (לא מחושבת מחדש באקסל)']);
  M.add([{ v: 'בדיקה', role: 'check' }, 'ההפרש בין הנוסחה לתוצאת האפליקציה — 0 כשהגיליון משחזר אותה']);
  M.add([]);
  M.add(head('גיליון', 'מה יש בו'));
  for (const [n, d] of [
    [D.name, 'לוח בקרה: הכיוון, המספרים המרכזיים, השוואה ותרשימים'],
    [S.inputs, 'התשובות שלכם'],
    [S.assumptions, 'ההנחות, עם מקור לכל מספר'],
    [S.cpi, 'מדד המחירים לצרכן — להצמדת מחיר הרכישה'],
    [S.calc, 'זכויות, היטל השבחה, קומבינציה, משכנתא והצעת מחיר לבנייה — בנוסחאות'],
    [S.tax, 'מס השבח על הרווח הריאלי — במכירה ליזם ובקומבינציה'],
    [S.routes, 'כל המסלולים: דירות, כסף, הלוואות, מסים, מצב במסירה'],
    ...flows.map((f, i) => [f.name, `תזרים חודשי של ${i === 0 ? 'הכיוון שלכם' : `אפשרות ${i + 1}`}, עם סיכומים לפי שלב`] as [string, string]),
  ])
    M.add([n, d]);
  M.add([]);
  M.add([note(CREDIT_TEXT)]);

  return writeXlsx(
    [D.spec([13, 13, 13, 13, 13, 13, 13, 13, 13, 13, 13, 13]), M.spec([34, 70]), I.spec([42, 22, 48], 3), A.spec([44, 16, 20, 60], 3), P.spec([10, 24, 28], 3), Cc.spec([40, 18, 42, 16, 12], 2), T.spec([38, 18, 50, 16, 12], 3), Rt.spec([46, 22, 18, 12, 14, 10, 14, 14, 12, 14, 14, 60, 14, 14, 16, 16, 16, 16, 14, 16, 16, 10, 14, 20], 3), ...flows.map((f) => f.spec([12, 10, 16, 52, 16, 14, 14, 8, 14, 14, 16, 16, 16], 15))],
    { title: 'מימוש חכם — ייצוא החישוב', created: x.computedAt, creator: AUTHOR_EN },
  );
}

const STAGES = ['חתימה', 'אישור והיתר', 'בנייה', 'מסירה', 'אחרי המסירה'] as const;

function flowSheet(name: string, r: StrategyResult, rank: number, A: Sheet, config: ProjectConfig): Sheet {
  const F = new Sheet(name, ['1D5FB8', 'B4500F', '00785F'][rank] ?? '64748B');
  const infl = config.analysis.inflation;
  const delivery = r.plan.completionMonth;
  const approval = permitMonth(config);
  F.add([{ v: `${rank === 0 ? 'הכיוון שלכם' : `אפשרות ${rank + 1}`}: ${strategyTitle(r)}`, role: 'title' }]);
  F.add([lab('חודש המסירה'), eng(delivery, 'int'), note('מהסימולציה')], 'delivery');
  F.add([lab('אינפלציה'), link(A.x('inflation'), infl, 'pct'), note('מגיליון ההנחות — להמרת סכומים צמודים למחירי היום')], 'infl');
  F.add([lab('חודש האישור / ההיתר'), link(A.x('permit'), approval, 'int')], 'approval');
  // Ledger rows from row 16 (index 15).
  const startRow = 16;
  // In date order, so the running total reads over time.
  const entries = r.ledger.filter((e) => e.amount > 1e-9).map((e, i) => ({ e, i })).sort((a, b) => a.e.month - b.e.month || a.i - b.i).map((x) => x.e);
  const endRow = startRow + Math.max(1, entries.length) - 1;
  const col = (L: string) => `$${L}$${startRow}:$${L}$${endRow}`;
  const today = (e: LedgerEntry) => (e.priceBasis === 'nominal' ? e.amount * Math.pow(1 + infl, -e.month / 12) : e.amount);
  const stage = (mth: number) => (mth <= 0 ? STAGES[0] : mth > delivery ? STAGES[4] : mth === delivery ? STAGES[3] : mth <= approval ? STAGES[1] : STAGES[2]);
  const flowOf = (e: LedgerEntry) => (e.direction === 'in' ? today(e) : e.payer === 'owner' && !e.deferred ? -today(e) : 0);
  const sum = (pred: (e: LedgerEntry) => boolean) => entries.filter(pred).reduce((s, e) => s + today(e), 0);
  const owner = (e: LedgerEntry) => e.direction === 'out' && e.payer === 'owner' && !e.deferred;
  const inUp = sum((e) => e.direction === 'in' && e.month <= delivery && e.category !== 'contingency_release');
  const outUp = sum((e) => owner(e) && e.month <= delivery && e.category !== 'contingency_reserve') + sum((e) => e.category === 'contingency_reserve') - sum((e) => e.category === 'contingency_release');
  const recv = sum((e) => e.direction === 'in' && e.month > delivery && e.category !== 'contingency_release');
  const pay = sum((e) => owner(e) && e.month > delivery && e.category !== 'contingency_reserve');
  const d = r.delivery;
  const net = d.apartmentsValue + d.fractionValue + inUp - outUp + recv - pay - d.interestToDelivery;
  const M = F.r('delivery');
  F.add([lab('נכנס עד המסירה (מחירי היום)'), fx(`SUMIFS(${col('K')},${col('G')},"נכנס",${col('A')},"<="&${M},${col('E')},"<>contingency_release")`, inUp, 'money'), eng(d.ownerCashIn, 'money'), check(`B5-C5`, inUp - d.ownerCashIn)]);
  F.add([
    lab('יוצא עד המסירה, כולל רזרבה נטו'),
    fx(
      `SUMIFS(${col('K')},${col('G')},"יוצא",${col('F')},"אתם",${col('H')},"לא",${col('A')},"<="&${M},${col('E')},"<>contingency_reserve")+SUMIFS(${col('K')},${col('E')},"contingency_reserve")-SUMIFS(${col('K')},${col('E')},"contingency_release")`,
      outUp,
      'money',
    ),
    eng(d.ownerCashOut, 'money'),
    check(`B6-C6`, outUp - d.ownerCashOut),
  ]);
  F.add([lab('לקבל אחרי המסירה'), fx(`SUMIFS(${col('K')},${col('G')},"נכנס",${col('A')},">"&${M},${col('E')},"<>contingency_release")`, recv, 'money'), eng(d.receivablesAfterDelivery, 'money'), check(`B7-C7`, recv - d.receivablesAfterDelivery)]);
  F.add([lab('לשלם אחרי המסירה'), fx(`SUMIFS(${col('K')},${col('G')},"יוצא",${col('F')},"אתם",${col('H')},"לא",${col('A')},">"&${M},${col('E')},"<>contingency_reserve")`, pay, 'money'), eng(d.payablesAfterDelivery, 'money'), check(`B8-C8`, pay - d.payablesAfterDelivery)]);
  F.add([lab('שווי הדירות במסירה (מחירי היום)'), eng(d.apartmentsValue, 'money')]);
  F.add([lab('שווי חלק דירה (מופחת, לא סחיר)'), eng(d.fractionValue, 'money')]);
  F.add([lab('ריבית עד המסירה'), eng(d.interestToDelivery, 'money'), note('מהסימולציה')]);
  F.add([lab('מצב נטו במסירה', true), fx('B9+B10+B5-B6+B7-B8-B11', net, 'money', true), eng(d.netPosition, 'money'), check('B12-C12', net - d.netPosition)]);
  F.add([lab('סיכום לפי שלב — בעמודות E עד G')]);
  // The stage table beside the summary (E2:G7): what you pay and receive in each stage (today's prices).
  F.rows[1].length = 4;
  F.rows[1][4] = { v: 'שלב', role: 'header' };
  F.rows[1][5] = { v: 'יוצא (אתם)', role: 'header' };
  F.rows[1][6] = { v: 'נכנס', role: 'header' };
  STAGES.forEach((st, k) => {
    const row = F.rows[2 + k];
    const o = entries.filter((e) => stage(e.month) === st && owner(e)).reduce((a, e) => a + today(e), 0);
    const i = entries.filter((e) => stage(e.month) === st && e.direction === 'in').reduce((a, e) => a + today(e), 0);
    while (row.length < 4) row.push(null);
    row[4] = { v: st, role: 'label' };
    row[5] = fx(`SUMIFS(${col('K')},${col('C')},$E${3 + k},${col('G')},"יוצא",${col('F')},"אתם",${col('H')},"לא")`, o, 'money');
    row[6] = fx(`SUMIFS(${col('K')},${col('C')},$E${3 + k},${col('G')},"נכנס")`, i, 'money');
  });
  F.add([]);
  F.add(head('חודש', 'שנה', 'שלב', 'תיאור', 'קוד', 'משלם', 'כיוון', 'נדחה', 'בסיס מחיר', 'סכום', 'סכום במחירי היום', 'תזרים לכם', 'מצטבר'));
  let running = 0;
  entries.forEach((e, k) => {
    const row = startRow + k;
    F.add([
      eng(e.month, 'int'),
      fx(`A${row}/12`, e.month / 12, 'dec2'),
      fx(`IF(A${row}<=0,"${STAGES[0]}",IF(A${row}>${M},"${STAGES[4]}",IF(A${row}=${M},"${STAGES[3]}",IF(A${row}<=${F.r('approval')},"${STAGES[1]}","${STAGES[2]}"))))`, stage(e.month), 'text'),
      eng(e.label, 'text'),
      eng(e.category, 'text'),
      eng(PAYER[e.payer] ?? e.payer, 'text'),
      eng(e.direction === 'in' ? 'נכנס' : 'יוצא', 'text'),
      eng(e.deferred ? 'כן' : 'לא', 'text'),
      eng(e.priceBasis === 'nominal' ? 'צמוד (נומינלי)' : 'מחירי היום', 'text'),
      eng(e.amount, 'money'),
      fx(`IF(I${row}="צמוד (נומינלי)",J${row}*(1+${F.r('infl')})^(-A${row}/12),J${row})`, today(e), 'money'),
      fx(`IF(G${row}="נכנס",K${row},IF(AND(F${row}="אתם",H${row}="לא"),-K${row},0))`, flowOf(e), 'money'),
      fx(k === 0 ? `L${row}` : `M${row - 1}+L${row}`, (running += flowOf(e)), 'money'),
    ]);
  });
  // Charts beside the summary: what you pay and receive in each stage, and the running total of your cash flow.
  const stageCats = STAGES.slice();
  const outs = STAGES.map((st) => entries.filter((e) => stage(e.month) === st && owner(e)).reduce((a, e) => a + today(e), 0));
  const ins = STAGES.map((st) => entries.filter((e) => stage(e.month) === st && e.direction === 'in').reduce((a, e) => a + today(e), 0));
  F.charts.push({
    type: 'col',
    title: 'מה משלמים ומקבלים בכל שלב (מחירי היום)',
    at: { col: 8, row: 0 },
    span: { cols: 5, rows: 13 },
    series: [
      { name: 'יוצא (אתם)', catRef: xrange(name, 4, 2, 4, 6), valRef: xrange(name, 5, 2, 5, 6), cats: stageCats, vals: outs, color: 'DC3C3D' },
      { name: 'נכנס', catRef: xrange(name, 4, 2, 4, 6), valRef: xrange(name, 6, 2, 6, 6), cats: stageCats, vals: ins, color: '0AAC23' },
    ],
  });
  if (entries.length > 1) {
    let acc = 0;
    F.charts.push({
      type: 'line',
      title: 'התזרים המצטבר שלכם לאורך הזמן',
      at: { col: 13, row: 0 },
      span: { cols: 6, rows: 13 },
      labels: false,
      legend: false,
      series: [
        {
          name: 'מצטבר',
          catRef: xrange(name, 0, startRow - 1, 0, endRow - 1),
          valRef: xrange(name, 12, startRow - 1, 12, endRow - 1),
          cats: entries.map((e) => `חודש ${e.month}`),
          vals: entries.map((e) => (acc += flowOf(e))),
          color: '257DE0',
        },
      ],
    });
  }
  return F;
}

const BLUE = '1E3A8A';
const TILE = 'F6F8FB';
const OPTION_COLORS = ['1D5FB8', 'B4500F', '00785F'];
const DEST_COLOR: Record<string, string> = {
  combination: '257DE0',
  sold_developer: 'F47230',
  sold_open_market: '00B894',
  sold_after_approval: 'F2A600',
  sold_other_owners: 'EE7FAC',
  built: '008A17',
  revenue_share: '6A4CE2',
  held: 'EC4647',
};

/**
 * The first sheet: a designed summary — banner, the direction, four key figures linked to the routes sheet, the options
 * side by side, and four native charts (money from you, position at delivery, where the rights go, money by stage).
 */
function dashboard(a: { x: ExportInput; top: ReturnType<typeof priorityRoutes>; routeRow: Map<StrategyResult, number>; flows: Sheet[]; R: number; lotId: string }): Sheet {
  const { x, top, routeRow, flows, R, lotId } = a;
  const D = new Sheet('לוח בקרה', BLUE);
  D.gridlines = false;
  const rt = (r0: StrategyResult, col: string) => `'${S.routes}'!$${col}$${(routeRow.get(r0) ?? 0) + 1}`;
  const area = x.result.rights.landAreaSqm;
  D.put(0, 0, { v: 'מימוש חכם — התוצאה שלכם', fill: BLUE, color: 'FFFFFF', size: 18, bold: true, align: 'center', valign: 'center' });
  D.merge(0, 0, 11, 0);
  D.heights[0] = 44;
  D.put(0, 1, {
    v: `\u200Fהקרקע: ${area.toLocaleString('he-IL', { maximumFractionDigits: 1 })} מ״ר בחלקה 33 · מגרש ${lotId} · ${R.toFixed(2)} יחידות דיור לפני מימוש · חושב ${x.computedAt.slice(0, 10)}`,
    fill: 'EEF3FB',
    color: BLUE,
    align: 'center',
    valign: 'center',
  });
  D.merge(0, 1, 11, 1);
  D.heights[1] = 24;
  const dir = top[0];
  if (!dir) {
    D.put(0, 3, { v: 'אין מסלול שאפשר לחשב עם הנתונים שהוזנו', size: 13, bold: true, color: BLUE });
    return D;
  }
  const r = dir.r;
  const fits = dir.kind === 'fits';
  D.put(0, 3, { v: `${fits ? 'הכיוון שלכם' : 'האפשרות הקרובה ביותר (לא המלצה)'}: ${strategyTitle(r)}`, size: 13, bold: true, color: BLUE, fill: 'E7F0FC', valign: 'center' });
  D.merge(0, 3, 11, 3);
  D.heights[3] = 30;
  const status = dir.kind === 'fits' ? (dir.condition ? 'מתאים בתנאי — ראו באפליקציה' : 'מתאים ליכולת שהזנתם') : dir.kind === 'price' ? 'תלוי במחיר שעוד לא ידוע' : 'לא מתאים ליכולת שהזנתם';
  D.put(0, 4, { v: `${FAMILY_LABELS[dir.family]} · ${status} · ${RISK_LABELS[riskLevel(r).level]}`, color: '4B5563', fill: 'E7F0FC' });
  D.merge(0, 4, 11, 4);
  // Four key figures (linked to the routes sheet).
  const tiles: { label: string; f: string; v: number; fmt: Fmt; sub: string }[] = [
    { label: 'דירות שלמות', f: rt(r, 'F'), v: r.metrics.wholeApartments, fmt: 'int', sub: r.plan.apartmentRooms.length ? r.plan.apartmentRooms.map((n) => `${n} חד׳`).join(' + ') : 'בסוף העסקה' },
    { label: 'כסף מכיסכם בסך הכול', f: rt(r, 'X'), v: giveGet(r, 0, 0).giveTotal, fmt: 'money', sub: `הון עצמי ${Math.round(giveGet(r, 0, 0).give.own).toLocaleString('he-IL')} + הלוואה ${Math.round(giveGet(r, 0, 0).give.loans).toLocaleString('he-IL')}` },
    { label: 'החזר חודשי', f: rt(r, 'I'), v: r.monthlyRepayment, fmt: 'money', sub: r.monthlyRepayment > 1 ? 'על המשכנתא, אחרי המסירה' : 'אין משכנתא חודשית' },
    { label: 'מצב נטו במסירה', f: rt(r, 'U'), v: r.delivery.netPosition, fmt: 'money', sub: r.priceDependency ? 'תלוי במחיר — תרחיש' : 'מחירי היום — לא כסף ביד' },
  ];
  tiles.forEach((t, i) => {
    const c = i * 3;
    D.put(c, 6, { v: t.label, fill: TILE, color: '4B5563', bold: true, align: 'center', valign: 'center', border: 'box' });
    D.merge(c, 6, c + 2, 6);
    D.put(c, 7, { f: t.f, v: t.v, fmt: t.fmt, fill: TILE, color: BLUE, size: 20, bold: true, align: 'center', valign: 'center', role: 'link', border: 'box' });
    D.merge(c, 7, c + 2, 7);
    D.put(c, 8, { v: t.sub, fill: TILE, color: '595959', size: 9, align: 'center', valign: 'center', border: 'box', wrap: true });
    D.merge(c, 8, c + 2, 8);
  });
  D.heights[6] = 22;
  D.heights[7] = 40;
  D.heights[8] = 30;
  // The options side by side.
  D.put(0, 10, { v: 'האפשרויות שלכם זו מול זו', role: 'header', size: 12, valign: 'center' });
  D.merge(0, 10, 11, 10);
  D.heights[10] = 24;
  const H = ['', 'מסלול', '', '', 'סוג עסקה', '', 'דירות שלמות', 'הון עצמי', 'הלוואה', 'סה״כ מכיסכם', 'החזר חודשי', 'מצב נטו במסירה'];
  H.forEach((h, c) => D.put(c, 11, { v: h || (c === 0 ? '#' : ''), fill: 'DCE6F5', color: BLUE, bold: true, align: 'center', border: 'bottom' }));
  D.merge(1, 11, 3, 11);
  D.merge(4, 11, 5, 11);
  const first = 12;
  top.forEach((p, i) => {
    const row = first + i;
    const pr = p.kind === 'price' || !!p.r.priceDependency;
    const fill = i === 0 ? 'EEF3FB' : 'FFFFFF';
    D.put(0, row, { v: i + 1, fmt: 'int', fill: OPTION_COLORS[i], color: 'FFFFFF', bold: true, align: 'center', valign: 'center' });
    D.put(1, row, { v: `${strategyTitle(p.r)}${pr ? ' (תלוי במחיר)' : ''}`, fill, bold: i === 0, wrap: true, valign: 'center' });
    D.merge(1, row, 3, row);
    D.put(4, row, { v: FAMILY_LABELS[p.family], fill, color: '4B5563', wrap: true, valign: 'center' });
    D.merge(4, row, 5, row);
    D.put(6, row, { f: rt(p.r, 'F'), v: p.r.metrics.wholeApartments, fmt: 'int', role: 'link', fill, align: 'center', valign: 'center' });
    const gg = giveGet(p.r, 0, 0);
    D.put(7, row, { f: `${rt(p.r, 'X')}-MIN(${rt(p.r, 'H')},${rt(p.r, 'X')})`, v: gg.give.own, fmt: 'money', role: 'link', fill, valign: 'center' });
    D.put(8, row, { f: `MIN(${rt(p.r, 'H')},${rt(p.r, 'X')})`, v: gg.give.loans, fmt: 'money', role: 'link', fill, valign: 'center' });
    D.put(9, row, { f: rt(p.r, 'X'), v: gg.giveTotal, fmt: 'money', role: 'link', fill, bold: true, valign: 'center' });
    D.put(10, row, { f: rt(p.r, 'I'), v: p.r.monthlyRepayment, fmt: 'money', role: 'link', fill, valign: 'center' });
    D.put(11, row, { f: `IF(${rt(p.r, 'D')}="כן",0,${rt(p.r, 'U')})`, v: pr ? 0 : p.r.delivery.netPosition, fmt: 'money', role: 'link', fill, bold: true, valign: 'center' });
    D.heights[row] = 32;
  });
  const last = first + top.length - 1;
  const titles = top.map((p) => strategyTitle(p.r));
  const name = D.name;
  // Charts.
  D.charts.push({
    type: 'bar',
    stacked: true,
    title: 'כסף מכיסכם בסך הכול: הון עצמי והלוואה',
    at: { col: 0, row: last + 2 },
    span: { cols: 6, rows: 16 },
    series: [
      { name: 'הון עצמי', catRef: xrange(name, 1, first, 1, last), valRef: xrange(name, 7, first, 7, last), cats: titles, vals: top.map((p) => giveGet(p.r, 0, 0).give.own), color: '257DE0' },
      { name: 'הלוואה', catRef: xrange(name, 1, first, 1, last), valRef: xrange(name, 8, first, 8, last), cats: titles, vals: top.map((p) => giveGet(p.r, 0, 0).give.loans), color: 'F47230' },
    ],
  });
  D.charts.push({
    type: 'bar',
    title: 'מצב נטו במסירה (0 = תלוי במחיר)',
    at: { col: 6, row: last + 2 },
    span: { cols: 6, rows: 16 },
    legend: false,
    series: [
      {
        name: 'מצב נטו במסירה',
        catRef: xrange(name, 1, first, 1, last),
        valRef: xrange(name, 11, first, 11, last),
        cats: titles,
        vals: top.map((p) => (p.kind === 'price' || p.r.priceDependency ? 0 : p.r.delivery.netPosition)),
        pointColors: top.map((_, i) => OPTION_COLORS[i]),
      },
    ],
  });
  // Where the direction's rights go (data table below the charts).
  const alloc = rightsAllocation(r, R).parts.filter((p) => p.rights > 1e-6);
  const tableRow = last + 2 + 34;
  D.put(0, tableRow, { v: 'נתוני התרשימים — לאן הולכות הזכויות בכיוון שלכם', role: 'header' });
  D.merge(0, tableRow, 5, tableRow);
  alloc.forEach((p, k) => {
    D.put(0, tableRow + 1 + k, { v: p.label, wrap: true });
    D.merge(0, tableRow + 1 + k, 3, tableRow + 1 + k);
    D.put(4, tableRow + 1 + k, { v: p.rights, fmt: 'dec2', role: 'engine' });
  });
  if (alloc.length) {
    D.charts.push({
      type: 'doughnut',
      title: 'לאן הולכות הזכויות',
      at: { col: 0, row: last + 19 },
      span: { cols: 6, rows: 15 },
      numFmt: '0%',
      series: [
        {
          name: 'זכויות',
          catRef: xrange(name, 0, tableRow + 1, 0, tableRow + alloc.length),
          valRef: xrange(name, 4, tableRow + 1, 4, tableRow + alloc.length),
          cats: alloc.map((p) => p.label),
          vals: alloc.map((p) => p.rights),
          pointColors: alloc.map((p) => DEST_COLOR[p.kind] ?? '94A3B8'),
        },
      ],
    });
  }
  const f1 = flows[0];
  if (f1) {
    const fc = f1.charts[0];
    if (fc) D.charts.push({ ...fc, title: 'הכיוון שלכם: מה משלמים ומקבלים בכל שלב', at: { col: 6, row: last + 19 }, span: { cols: 6, rows: 15 } });
  }
  D.put(0, tableRow + alloc.length + 2, {
    v: 'אומדן בלבד — לא שומה, ייעוץ משפטי, ייעוץ מס או אישור בנק. הפירוט, הנוסחאות והמקורות — בגיליונות הבאים.',
    role: 'note',
    wrap: true,
  });
  D.merge(0, tableRow + alloc.length + 2, 11, tableRow + alloc.length + 2);
  return D;
}
