/**
 * The live guide: its "seen" flag is kept across visits, survives finishing the wizard without saving, and is
 * removed by "forget" (so the guide shows again). The step lists are well-formed.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { clearInputs, loadTourSeen, saveTourSeen, STORAGE_KEY, TOUR_KEY } from '../../src/hooks/storage';
import { TOURS } from '../../src/components/tour/steps';

function memoryStorage() {
  const store = new Map<string, string>();
  const ls = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
    key: (i: number) => [...store.keys()][i] ?? null,
    get length() {
      return store.size;
    },
  };
  (globalThis as unknown as { window: unknown }).window = { localStorage: ls };
  return store;
}
afterEach(() => {
  delete (globalThis as unknown as { window?: unknown }).window;
});

describe('guide seen flag', () => {
  it('round-trips per tour', () => {
    memoryStorage();
    expect(loadTourSeen()).toEqual({ wizard: false, results: false });
    saveTourSeen('wizard');
    expect(loadTourSeen()).toEqual({ wizard: true, results: false });
    saveTourSeen('results');
    expect(loadTourSeen()).toEqual({ wizard: true, results: true });
  });
  it('finishing the wizard without saving keeps it; "forget" removes it (and everything else)', () => {
    const store = memoryStorage();
    saveTourSeen('wizard');
    store.set(STORAGE_KEY, '{}');
    store.set('mimush-chacham:advanced-view', '1');
    clearInputs({ keepTour: true });
    expect([...store.keys()]).toEqual([TOUR_KEY]);
    clearInputs();
    expect(store.size).toBe(0);
    expect(loadTourSeen()).toEqual({ wizard: false, results: false });
  });
  it('broken storage never throws', () => {
    (globalThis as unknown as { window: unknown }).window = { localStorage: { getItem: () => '{oops', setItem: () => { throw new Error('quota'); } } };
    expect(loadTourSeen()).toEqual({});
    expect(() => saveTourSeen('wizard')).not.toThrow();
  });
});

describe('guide steps', () => {
  it('each tour has unique ids, a target and plain Hebrew text', () => {
    for (const steps of Object.values(TOURS)) {
      expect(steps.length).toBeGreaterThanOrEqual(4);
      expect(new Set(steps.map((s) => s.id)).size).toBe(steps.length);
      for (const s of steps) {
        expect(s.target.length).toBeGreaterThan(3);
        expect(s.title).toMatch(/[א-ת]/);
        expect(s.text).toMatch(/[א-ת]/);
        expect(s.text.length).toBeLessThan(140);
      }
    }
  });
});
