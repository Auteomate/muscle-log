import { editEntry, type NewEntry } from '../domain/logging';
import type { DayKey, Workout } from '../domain/types';

/** A note that has been typed but isn't stored yet. */
export interface Draft extends NewEntry {
  day: DayKey;
  text: string;
  /** True once storing it has failed, until it works. */
  failed: boolean;
}

/** Holds typed notes until they are safely stored, so redrawing or closing a screen can't lose one. */
export interface Notes {
  typed(d: Omit<Draft, 'failed'>): void;
  draft(day: DayKey, exerciseId: string): Draft | null;
  failed(): Draft[];
  /** Stores every typed note. One that fails is kept, and tried again next time. */
  save(): Promise<void>;
  /** Forgets a draft that was stored some other way. One typed since then is kept. */
  done(d: Draft | null): void;
}

export function createNotes(
  editWorkout: (day: DayKey, change: (w: Workout) => Workout) => Promise<void>, changed: () => void,
): Notes {
  const drafts = new Map<string, Draft>();
  const keyOf = (day: DayKey, exerciseId: string) => `${day} ${exerciseId}`;

  const notes: Notes = {
    typed(d) {
      const key = keyOf(d.day, d.exerciseId);
      drafts.set(key, { ...d, failed: drafts.get(key)?.failed ?? false });
    },
    draft: (day, exerciseId) => drafts.get(keyOf(day, exerciseId)) ?? null,
    failed: () => [...drafts.values()].filter((d) => d.failed),
    done(d) {
      if (d && notes.draft(d.day, d.exerciseId) === d) drafts.delete(keyOf(d.day, d.exerciseId));
    },
    async save() {
      if (!drafts.size) return;
      await Promise.all([...drafts.values()].map(async (d) => {
        try {
          await editWorkout(d.day, (w) => editEntry(w, d, (e) => ({ ...e, note: d.text.trim() })));
          notes.done(d);
        } catch (error) {
          console.error(error);
          const now = notes.draft(d.day, d.exerciseId);
          if (now) now.failed = true;
        }
      }));
      changed();
    },
  };
  return notes;
}
