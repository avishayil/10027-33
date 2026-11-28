/**
 * Optional local persistence of the user's answers — only after explicit consent in the wizard.
 * Data stays in this browser's localStorage; it is never sent anywhere. Every access is guarded,
 * because storage can be unavailable (private mode, blocked site data).
 */
import { PROJECT_CONFIG } from '../data/config';
import type { Goal, TaxArrangement } from '../domain/types';

/** Every key this app writes starts with this prefix. */
export const APP_PREFIX = 'mimush-chacham:';
export const STORAGE_KEY = `${APP_PREFIX}answers:v1`;

export interface SavedInputs {
  version: 1;
  areaMode: 'sqm' | 'fraction';
  areaText: string;
  fractionText: string;
  lotId: string;
  capitalText: string;
  repaymentMode: 'amount' | 'none' | 'unknown';
  repaymentText: string;
  goal: Goal;
  combinationPct: number;
  developerMarkup: number;
  basisText: string;
  /** Year the land was bought (rc.5). Older saves: ''. */
  acquisitionYearText?: string;
  deadlineYears: number;
  /** Added in iteration 3; older saved answers without it are migrated to 'unknown'. */
  soleHome?: 'unknown' | 'yes' | 'no' | 'replacement';
  /** Kept for older saves; the base assumption is always a gross deal and a saved value is not applied. */
  taxArrangement?: TaxArrangement;
  /** Optional actual-offer terms and borrowing on another property (iteration 6). Older saves: empty / false. */
  levyCapText?: string;
  developerPaysInterest?: boolean;
  otherPropertyLimitText?: string;
}

const GOALS: Goal[] = ['balanced', 'maximize_apartments', 'passive_income', 'immediate_cash', 'minimize_risk'];

function isValid(x: unknown): x is SavedInputs {
  if (!x || typeof x !== 'object') return false;
  const o = x as Record<string, unknown>;
  const str = (k: string) => typeof o[k] === 'string';
  const num = (k: string) => typeof o[k] === 'number' && Number.isFinite(o[k] as number);
  return (
    o.version === 1 &&
    (o.areaMode === 'sqm' || o.areaMode === 'fraction') &&
    ['areaText', 'fractionText', 'lotId', 'capitalText', 'repaymentText', 'basisText'].every(str) &&
    (o.repaymentMode === 'amount' || o.repaymentMode === 'none' || o.repaymentMode === 'unknown') &&
    GOALS.includes(o.goal as Goal) &&
    ['combinationPct', 'developerMarkup', 'deadlineYears'].every(num) &&
    (o.soleHome === undefined || o.soleHome === 'unknown' || o.soleHome === 'yes' || o.soleHome === 'no' || o.soleHome === 'replacement') &&
    (o.taxArrangement === undefined || o.taxArrangement === 'gross' || o.taxArrangement === 'mixed' || o.taxArrangement === 'net') &&
    (o.levyCapText === undefined || typeof o.levyCapText === 'string') &&
    (o.acquisitionYearText === undefined || typeof o.acquisitionYearText === 'string') &&
    (o.otherPropertyLimitText === undefined || typeof o.otherPropertyLimitText === 'string') &&
    (o.developerPaysInterest === undefined || typeof o.developerPaysInterest === 'boolean')
  );
}

export function loadInputs(): SavedInputs | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isValid(parsed)) return null;
    // V1 / D-2: a saved goal is kept as it is (the wizard offers three, the advanced view all five) — never replaced.
    const goal: Goal = parsed.goal;
    // A saved lot the current tables no longer have is dropped (the default lot is then assumed and flagged).
    const lotId = PROJECT_CONFIG.rights.lotIds.includes(parsed.lotId) ? parsed.lotId : '';
    return { soleHome: 'unknown', acquisitionYearText: '', ...parsed, levyCapText: '', developerPaysInterest: false, otherPropertyLimitText: '', taxArrangement: 'gross', goal, lotId };
  } catch {
    return null;
  }
}

export function saveInputs(inputs: SavedInputs): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(inputs));
    return true;
  } catch {
    return false;
  }
}

/**
 * Removes what this app stored in the browser: the saved answers and the display preference (V1 / MH-08) — and the
 * "guide seen" flag, unless `keepTour` (finishing the wizard without saving keeps it; "forget" removes everything, so
 * the guide shows again).
 */
export function clearInputs(opts: { keepTour?: boolean } = {}): void {
  try {
    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(APP_PREFIX) && !(opts.keepTour && k === TOUR_KEY)) keys.push(k);
    }
    for (const k of keys) window.localStorage.removeItem(k);
  } catch {
    // Storage unavailable — nothing to clear.
  }
}

/** Which guided tours the user has already seen. Not personal data, so it is kept even when answers are not saved. */
export const TOUR_KEY = `${APP_PREFIX}tour:v1`;
export type TourId = 'wizard' | 'results';

export function loadTourSeen(): Partial<Record<TourId, boolean>> {
  try {
    const raw = window.localStorage.getItem(TOUR_KEY);
    const o: unknown = raw ? JSON.parse(raw) : {};
    if (!o || typeof o !== 'object') return {};
    const r = o as Record<string, unknown>;
    return { wizard: r.wizard === true, results: r.results === true };
  } catch {
    return {};
  }
}

export function saveTourSeen(id: TourId): void {
  try {
    window.localStorage.setItem(TOUR_KEY, JSON.stringify({ ...loadTourSeen(), [id]: true }));
  } catch {
    // Storage unavailable — the guide may show again next time.
  }
}
