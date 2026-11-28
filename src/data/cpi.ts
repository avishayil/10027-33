/**
 * Israel's consumer price index (מדד המחירים לצרכן): December-to-December changes by year, and the change so far in
 * the current year. Used to index the purchase price for the capital-gains (מס שבח) real gain. Sources: Central Bureau
 * of Statistics series (via data24.co.il, table "מדד המחירים לצרכן — כללי", published 15.10.2026) and Globes' annual
 * table (cross-checked); retrieved 2026-11-28.
 *
 * The purchase month is not asked, so half of the purchase year's change is counted (mid-year). Exact indexation
 * uses the known index of the purchase month and of the sale — for a tax adviser to confirm.
 */
export const CPI_SOURCE = {
  label: 'הלשכה המרכזית לסטטיסטיקה — מדד המחירים לצרכן (שינוי דצמבר לדצמבר)',
  url: 'https://data24.co.il/indices/cpi',
  retrievedAt: '2026-11-28',
} as const;

/** December-to-December change of each year (1986 onward — after the 1985 stabilisation and the new shekel). */
export const CPI_DEC_CHANGES: Record<number, number> = {
  1986: 0.197,
  1987: 0.161,
  1988: 0.164,
  1989: 0.207,
  1990: 0.176,
  1991: 0.18,
  1992: 0.094,
  1993: 0.112,
  1994: 0.145,
  1995: 0.081,
  1996: 0.106,
  1997: 0.07,
  1998: 0.086,
  1999: 0.013,
  2000: 0,
  2001: 0.014,
  2002: 0.065,
  2003: -0.019,
  2004: 0.012,
  2005: 0.024,
  2006: -0.001,
  2007: 0.034,
  2008: 0.038,
  2009: 0.039,
  2010: 0.027,
  2011: 0.022,
  2012: 0.016,
  2013: 0.018,
  2014: -0.002,
  2015: -0.01,
  2016: -0.002,
  2017: 0.003,
  2018: 0.008,
  2019: -0.004,
  2020: -0.007,
  2021: 0.028,
  2022: 0.053,
  2023: 0.03,
  2024: 0.032,
  2025: 0.026,
};

/** The current year so far: December 2025 (103.6) → September 2026 (105.3), base average 2024. */
export const CPI_YEAR_TO_DATE = { year: 2026, change: 105.3 / 103.6 - 1, through: '2026-09' } as const;

export const CPI_FIRST_YEAR = 1986;

const change = (y: number) => (y === CPI_YEAR_TO_DATE.year ? CPI_YEAR_TO_DATE.change : (CPI_DEC_CHANGES[y] ?? 0));

/** Index factor from a purchase during `year` (mid-year) to today. */
export function cpiFactor(year: number): number {
  const from = Math.max(CPI_FIRST_YEAR, Math.min(CPI_YEAR_TO_DATE.year, Math.round(year)));
  let f = Math.pow(1 + change(from), 0.5);
  for (let y = from + 1; y <= CPI_YEAR_TO_DATE.year; y += 1) f *= 1 + change(y);
  return f;
}

/** Index factor from a purchase during `year` to the end of 1993 (1 for purchases from 1994 on). */
export function cpiFactorTo1993(year: number): number {
  const from = Math.max(CPI_FIRST_YEAR, Math.round(year));
  if (from > 1993) return 1;
  let f = Math.pow(1 + change(from), 0.5);
  for (let y = from + 1; y <= 1993; y += 1) f *= 1 + change(y);
  return f;
}
