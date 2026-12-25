import builtIn from '../data-gen/exercises.json';
import type { Correction, Exercise, SetType } from './types';

const BUILT_IN = builtIn as unknown as Exercise[];

/** Strength exercises that are held or carried, so they are timed. */
const TIMED = new Set([
  'Plank', 'Isometric_Chest_Squeezes', 'Isometric_Neck_Exercise_-_Front_And_Back', 'Isometric_Neck_Exercise_-_Sides',
  'Farmers_Walk', 'Rickshaw_Carry', 'Yoke_Walk',
]);

export interface Catalog {
  get(id: string): Exercise | undefined;
  all(): Exercise[];
}

/** The built-in list with corrected muscles applied, plus added exercises. */
export function makeCatalog(custom: Exercise[], corrections: Correction[]): Catalog {
  const byId = new Map([...BUILT_IN, ...custom].map((e) => [e.id, e]));
  for (const { exerciseId, muscles } of corrections) {
    const e = byId.get(exerciseId);
    if (e) byId.set(exerciseId, { ...e, muscles });
  }
  const all = [...byId.values()];
  return { get: (id) => byId.get(id), all: () => all };
}

export function defaultSetType(e: Exercise): SetType {
  if (e.kind !== 'strength' || TIMED.has(e.id)) return 'time';
  return e.equipment === 'body only' || e.equipment === null ? 'reps' : 'weight';
}

/** Orders exercises with the most recently used first, then well-known ones, then A to Z. */
export function byUsefulness(recentIds: string[]): (a: Exercise, b: Exercise) => number {
  const recency = new Map(recentIds.map((id, i) => [id, i]));
  const rank = (e: Exercise) => recency.get(e.id) ?? recentIds.length + (e.common ? 0 : 1);
  return (a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, 'en');
}

const squash = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/** Exercises whose name contains every typed word, ignoring case, spaces and punctuation. */
export function search(
  c: Catalog, query: string, { stretchesOnly, recentIds }: { stretchesOnly: boolean; recentIds: string[] },
): Exercise[] {
  const words = query.split(/\s+/).map(squash).filter(Boolean);
  return c.all()
    .filter((e) => (!stretchesOnly || e.kind === 'stretch') && words.every((w) => squash(e.name).includes(w)))
    .sort(byUsefulness(recentIds));
}
