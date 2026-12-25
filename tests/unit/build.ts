import type { Entry, SetEntry, Workout } from '../../src/domain/types';

export const set = (s: Partial<SetEntry> = {}): SetEntry => ({ weightKg: 20, reps: 10, savedAt: 0, live: true, ...s });

export const entry = (exerciseId: string, sets: SetEntry[] = [set()], more: Partial<Entry> = {}): Entry => ({
  id: `entry-${exerciseId}`, exerciseId, name: exerciseId.replace(/_/g, ' '), type: 'weight', sets, note: '', ...more,
});

/** A workout with one set of each exercise. */
export const w = (day: string, ...ids: string[]): Workout => ({ day, entries: ids.map((id) => entry(id)) });
