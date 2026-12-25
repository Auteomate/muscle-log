import { type DBSchema, openDB } from 'idb';
import type { FadeDays } from '../domain/lighting';
import type { Correction, DayKey, Exercise, Workout } from '../domain/types';

/** Everything a backup holds. */
export interface Snapshot {
  workouts: Workout[];
  custom: Exercise[];
  corrections: Correction[];
}

export interface Settings {
  look: 'glass' | 'flat';
  /** How many days the first page covers, which is how long its colours take to fade. */
  fadeDays: FadeDays;
  lastBackupAt: number | null;
}

/** Every write resolves only once it is safely stored, and rejects otherwise. */
export interface Store {
  load(): Promise<Snapshot & { settings: Settings }>;
  /**
   * Changes one day's workout and returns it. The change is applied to what is stored at that moment,
   * so another open copy of the app never has its sets overwritten.
   */
  editWorkout(day: DayKey, change: (w: Workout) => Workout): Promise<Workout>;
  putCustom(e: Exercise): Promise<void>;
  putCorrection(c: Correction): Promise<void>;
  putSettings(s: Settings): Promise<void>;
  replaceAll(s: Snapshot): Promise<void>;
}

interface Schema extends DBSchema {
  workouts: { key: DayKey; value: Workout };
  custom: { key: string; value: Exercise };
  corrections: { key: string; value: Correction };
  settings: { key: 'app'; value: Settings };
}

const DEFAULTS: Settings = { look: 'flat', fadeDays: 7, lastBackupAt: null };
const LOG_STORES = ['workouts', 'custom', 'corrections'] as const;

/** Runs the writes of one transaction, and resolves once they are stored. If anything fails, none of them are kept. */
async function allOrNothing<T>(tx: { done: Promise<void>; abort(): void }, work: () => Promise<T>): Promise<T> {
  try {
    const result = await work();
    await tx.done;
    return result;
  } catch (error) {
    try { tx.abort(); } catch { /* it has already aborted */ }
    await tx.done.catch(() => {});
    throw error;
  }
}

export async function openStore(): Promise<Store> {
  const db = await openDB<Schema>('muscle-log', 1, {
    upgrade(db) {
      db.createObjectStore('workouts', { keyPath: 'day' });
      db.createObjectStore('custom', { keyPath: 'id' });
      db.createObjectStore('corrections', { keyPath: 'exerciseId' });
      db.createObjectStore('settings');
    },
  });

  return {
    async load() {
      const [workouts, custom, corrections, settings] = await Promise.all([
        db.getAll('workouts'), db.getAll('custom'), db.getAll('corrections'), db.get('settings', 'app'),
      ]);
      return { workouts: workouts.reverse(), custom, corrections, settings: { ...DEFAULTS, ...settings } };
    },
    async editWorkout(day, change) {
      const tx = db.transaction('workouts', 'readwrite');
      return allOrNothing(tx, async () => {
        const next = change((await tx.store.get(day)) ?? { day, entries: [] });
        await (next.entries.length ? tx.store.put(next) : tx.store.delete(day));
        return next;
      });
    },
    // idb's one-call helpers resolve after the transaction has completed.
    async putCustom(e) { await db.put('custom', e); },
    async putCorrection(c) { await db.put('corrections', c); },
    async putSettings(s) { await db.put('settings', s, 'app'); },

    async replaceAll(s) {
      const tx = db.transaction(LOG_STORES, 'readwrite');
      await allOrNothing(tx, async () => {
        // A failed write also fails the transaction, which reports it.
        const inTransaction = (write: Promise<unknown>) => void write.catch(() => {});
        for (const name of LOG_STORES) {
          const store = tx.objectStore(name) as unknown as { clear(): Promise<void>; put(v: unknown): Promise<unknown> };
          inTransaction(store.clear());
          for (const item of s[name]) inTransaction(store.put(item));
        }
      });
    },
  };
}

/** Asks the browser not to clear the saved workouts when space runs low. */
export async function askToPersist(): Promise<boolean> {
  return (await navigator.storage?.persist?.().catch(() => false)) ?? false;
}
