import type { Snapshot } from '../data/store';
import { dayOf } from './dates';
import type { Correction, DayKey, Entry, Exercise, Muscles, SetEntry, Workout } from './types';

const APP = 'muscle-log';
const VERSION = 1;

export type Parsed =
  | { ok: true; snapshot: Snapshot; summary: { workouts: number; from: DayKey | null; to: DayKey | null } }
  | { ok: false; message: string };

export function makeBackup(s: Snapshot, now: number): { filename: string; text: string } {
  const { workouts, custom, corrections } = s;
  const file = { app: APP, version: VERSION, exportedAt: new Date(now).toISOString(), workouts, custom, corrections };
  return { filename: `muscle-log-backup-${dayOf(now)}.json`, text: JSON.stringify(file, null, 1) };
}

type Obj = Record<string, unknown>;

const check = (ok: boolean) => { if (!ok) throw new Error('damaged'); };
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const obj = (v: unknown): Obj => { check(isObj(v)); return v as Obj; };
const text = (v: unknown): string => { check(typeof v === 'string'); return v as string; };
const flag = (v: unknown): boolean => { check(typeof v === 'boolean'); return v as boolean; };
const number = (v: unknown, min: number): number => { check(typeof v === 'number' && Number.isFinite(v) && v >= min); return v as number; };
const list = <T>(v: unknown, read: (item: unknown) => T): T[] => { check(Array.isArray(v)); return (v as unknown[]).map(read); };
const oneOf = <T extends string>(v: unknown, options: readonly T[]): T => { check(options.includes(v as T)); return v as T; };
const unique = <T>(items: T[], key: (item: T) => string): T[] => { check(new Set(items.map(key)).size === items.length); return items; };

function readDay(v: unknown): DayKey {
  const day = text(v);
  const d = new Date(`${day}T00:00:00Z`);
  check(/^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(d.getTime()) && d.toISOString().startsWith(day));
  return day;
}

function readMuscles(v: unknown): Muscles {
  return Object.fromEntries(Object.entries(obj(v)).map(([name, strength]) => {
    check(number(strength, 0) <= 1);
    return [name, strength as number];
  }));
}

function readSet(v: unknown): SetEntry {
  const s = obj(v);
  return {
    ...(s.weightKg !== undefined && { weightKg: number(s.weightKg, 0) }),
    ...(s.reps !== undefined && { reps: number(s.reps, 1) }),
    ...(s.seconds !== undefined && { seconds: number(s.seconds, 1) }),
    savedAt: number(s.savedAt, 0),
    live: flag(s.live),
  };
}

function readEntry(v: unknown): Entry {
  const e = obj(v);
  return {
    id: text(e.id), exerciseId: text(e.exerciseId), name: text(e.name),
    type: oneOf(e.type, ['weight', 'reps', 'time']), sets: list(e.sets, readSet), note: text(e.note),
  };
}

function readWorkout(v: unknown): Workout {
  const w = obj(v);
  return { day: readDay(w.day), entries: unique(list(w.entries, readEntry), (e) => e.exerciseId) };
}

function readExercise(v: unknown): Exercise {
  const e = obj(v);
  return {
    id: text(e.id), name: text(e.name), kind: oneOf(e.kind, ['strength', 'cardio', 'stretch']),
    equipment: e.equipment === null ? null : text(e.equipment), muscles: readMuscles(e.muscles),
  };
}

function readCorrection(v: unknown): Correction {
  const c = obj(v);
  return { exerciseId: text(c.exerciseId), muscles: readMuscles(c.muscles) };
}

/** Checks a whole file before anything is replaced. Never throws. */
export function parseBackup(source: string): Parsed {
  const damaged: Parsed = { ok: false, message: 'This file is damaged or incomplete.' };
  const notOurs: Parsed = { ok: false, message: "This isn't a Muscle log backup." };
  // An empty file is a copy that never finished. Anything else that doesn't begin like a backup is some other file.
  if (!/^\s*(\{|$)/.test(source)) return notOurs;
  let file: unknown;
  try { file = JSON.parse(source); } catch { return damaged; }
  if (!isObj(file) || file.app !== APP) return notOurs;
  if (typeof file.version === 'number' && file.version > VERSION) {
    return { ok: false, message: 'This backup is from a newer version of the app. Update the app, then try again.' };
  }
  try {
    check(file.version === VERSION);
    const workouts = unique(list(file.workouts, readWorkout), (w) => w.day);
    workouts.sort((a, b) => b.day.localeCompare(a.day));
    const custom = unique(list(file.custom, readExercise), (e) => e.id);
    const corrections = unique(list(file.corrections, readCorrection), (c) => c.exerciseId);
    return {
      ok: true, snapshot: { workouts, custom, corrections },
      summary: { workouts: workouts.length, from: workouts.at(-1)?.day ?? null, to: workouts[0]?.day ?? null },
    };
  } catch {
    return damaged;
  }
}
