import { type DBSchema, openDB } from 'idb';
import type { Correction, DayKey, Exercise, Workout } from '../domain/types';

/** Everything a backup holds. */
export interface Snapshot {
  workouts: Workout[];
  custom: Exercise[];
  corrections: Correction[];
}

export interface Settings {
  look: 'glass' | 'flat';
  lastBackupAt: number | null;
}

/** Every write resolves only once it is safely stored, and rejects otherwise. */
export interface Store {
  load(): Promise<Snapshot & { settings: Settings }>;
  putWorkout(w: Workout): Promise<void>;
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

const DEFAULTS: Settings = { look: 'glass', lastBackupAt: null };
const LOG_STORES = ['workouts', 'custom', 'corrections'] as const;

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
    // idb's one-call helpers resolve after the transaction has completed.
    async putWorkout(w) {
      if (w.entries.length) await db.put('workouts', w);
      else await db.delete('workouts', w.day);
    },
    async putCustom(e) { await db.put('custom', e); },
    async putCorrection(c) { await db.put('corrections', c); },
    async putSettings(s) { await db.put('settings', s, 'app'); },

    async replaceAll(s) {
      const tx = db.transaction(LOG_STORES, 'readwrite');
      const done = tx.done;
      try {
        // A failed write also fails the transaction, so `done` reports it.
        const inTransaction = (write: Promise<unknown>) => void write.catch(() => {});
        for (const name of LOG_STORES) {
          const store = tx.objectStore(name) as unknown as { clear(): Promise<void>; put(v: unknown): Promise<unknown> };
          inTransaction(store.clear());
          for (const item of s[name]) inTransaction(store.put(item));
        }
        await done;
      } catch (error) {
        // Without this, the writes made before the failure would still be kept.
        try { tx.abort(); } catch { /* it has already aborted */ }
        await done.catch(() => {});
        throw error;
      }
    },
  };
}

/** Asks the browser not to clear the saved workouts when space runs low. */
export async function askToPersist(): Promise<boolean> {
  return (await navigator.storage?.persist?.().catch(() => false)) ?? false;
}
