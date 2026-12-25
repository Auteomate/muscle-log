import { daysBetween } from './dates';
import type { Catalog } from './exercises';
import { expand, GROUPS, type Region } from './muscles';
import type { DayKey, Workout } from './types';

export type Mode = 'trained' | 'stretched';

export interface Light {
  /** 'main' was worked directly, 'help' only helped. */
  part: 'main' | 'help';
  /** Over 0, up to 1. */
  level: number;
}

export type Lights = Map<Region, Light>;

/** How many days a workout's colour can take to fade away. */
export const FADES = [7, 14, 28] as const;
export type FadeDays = (typeof FADES)[number];

const HELP = 0.6;

const brighter = (a: Light, b: Light) => (a.part === b.part ? a.level > b.level : a.part === 'main');

/** Keeps the stronger light: a main muscle always beats a helping one, whatever their levels. */
export function mergeLight(lights: Lights, r: Region, next: Light): void {
  const now = lights.get(r);
  if (!now || brighter(next, now)) lights.set(r, next);
}

function addWorkout(lights: Lights, w: Workout, mode: Mode, c: Catalog, freshness: number): void {
  for (const entry of w.entries) {
    const e = c.get(entry.exerciseId);
    if (!e || !entry.sets.length || (e.kind === 'stretch') !== (mode === 'stretched')) continue;
    for (const [r, graded] of expand(e.muscles)) {
      if (graded <= 0) continue;
      const strength = e.kind === 'cardio' ? Math.min(graded, HELP) : graded;
      mergeLight(lights, r, { part: strength >= 1 ? 'main' : 'help', level: strength * freshness });
    }
  }
}

/** The past `days` days, fading evenly to nothing on the last. */
export function lightRecent(workouts: Workout[], today: DayKey, days: FadeDays, mode: Mode, c: Catalog): Lights {
  const lights: Lights = new Map();
  for (const w of workouts) {
    const age = Math.max(0, daysBetween(w.day, today)); // a workout dated tomorrow counts as today's
    if (age < days) addWorkout(lights, w, mode, c, 1 - age / days);
  }
  return lights;
}

/** One session on its own, without fading. */
export function lightWorkout(w: Workout, mode: Mode, c: Catalog): Lights {
  const lights: Lights = new Map();
  addWorkout(lights, w, mode, c, 1);
  return lights;
}

/** The important muscle groups with nothing worked directly. */
export function missedGroups(recent: Lights): string[] {
  return GROUPS.filter((g) => !g.regions.some((r) => recent.get(r)?.part === 'main')).map((g) => g.name);
}

/** How strongly to draw a light, so that even the faintest differs from an unlit muscle. */
export function shownStrength(l: Light): number {
  return 0.2 + 0.8 * l.level;
}
