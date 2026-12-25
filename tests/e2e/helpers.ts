import { type Page, test as base } from '@playwright/test';
import type { Settings, Snapshot } from '../../src/data/store';
import type { Entry, SetEntry, SetType, Workout } from '../../src/domain/types';

/** Every browser test runs on Friday 25 December 2026, in the morning. */
export const TODAY = '2026-12-25';

export const test = base.extend({
  page: async ({ page }, use) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.clock.install({ time: new Date('2026-12-25T10:00:00+08:00') });
    await use(page);
    base.expect(errors, 'errors on the page').toEqual([]);
  },
});
export { expect } from '@playwright/test';

export const sets = (n: number, s: Partial<SetEntry>): SetEntry[] =>
  Array.from({ length: n }, () => ({ savedAt: 0, live: true, ...s }));

export const entry = (exerciseId: string, name: string, type: SetType, s: SetEntry[], note = ''): Entry =>
  ({ id: `entry-${exerciseId}`, exerciseId, name, type, sets: s, note });

export const bench = (n = 4) => entry('Dumbbell_Bench_Press', 'Dumbbell Bench Press', 'weight', sets(n, { reps: 10, weightKg: 22 }));
export const pullups = () => entry('Pullups', 'Pullups', 'reps', sets(4, { reps: 8 }));
export const hamstrings = () => entry('Hamstring_Stretch', 'Hamstring Stretch', 'time', sets(2, { seconds: 30 }));
export const day = (d: string, ...entries: Entry[]): Workout => ({ day: d, entries });

export async function start(page: Page): Promise<void> {
  await page.goto('./');
  await page.getByRole('heading', { level: 1 }).waitFor();
}

/** Fills the phone's database, then reloads. Opens on Flat unless told otherwise. */
export async function seed(page: Page, s: Partial<Snapshot> & { settings?: Partial<Settings> } = {}): Promise<void> {
  await start(page);
  await page.evaluate(async ({ workouts = [], custom = [], corrections = [], settings }) => {
    const db = await new Promise<IDBDatabase>((ok, no) => {
      const r = indexedDB.open('muscle-log');
      r.onsuccess = () => ok(r.result);
      r.onerror = () => no(r.error);
    });
    const tx = db.transaction(['workouts', 'custom', 'corrections', 'settings'], 'readwrite');
    for (const w of workouts) tx.objectStore('workouts').put(w);
    for (const e of custom) tx.objectStore('custom').put(e);
    for (const c of corrections) tx.objectStore('corrections').put(c);
    tx.objectStore('settings').put({ look: 'flat', lastBackupAt: null, ...settings }, 'app');
    await new Promise((ok, no) => { tx.oncomplete = ok; tx.onerror = no; });
    db.close();
  }, s);
  await page.reload();
  await page.getByRole('heading', { level: 1 }).waitFor();
}

/** Drags a finger sideways across something, with real touches: a mouse doesn't show when the browser takes a swipe for scrolling. */
export async function swipe(page: Page, selector: string, dx: number): Promise<void> {
  const b = (await page.locator(selector).boundingBox())!;
  const [x, y] = [b.x + b.width / 2 - dx / 2, b.y + b.height / 2];
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: number) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at === undefined ? [] : [{ x: at, y }] });
  await touch('touchStart', x);
  for (let i = 1; i <= 8; i++) await touch('touchMove', x + (dx * i) / 8);
  await touch('touchEnd');
  await cdp.detach();
}

/** Makes saving fail, as it does when the phone is full, until `page.evaluate(() => { window.full = false; })`. */
export async function fillStorage(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as { full: boolean };
    w.full = true;
    for (const name of ['put', 'delete'] as const) {
      const real = IDBObjectStore.prototype[name] as (...a: unknown[]) => IDBRequest;
      (IDBObjectStore.prototype as unknown as Record<string, unknown>)[name] = function (this: IDBObjectStore, ...a: unknown[]) {
        if (w.full) throw new DOMException('Storage is full', 'QuotaExceededError');
        return real.apply(this, a);
      };
    }
  });
}
export const freeStorage = (page: Page) => page.evaluate(() => { (window as unknown as { full: boolean }).full = false; });
