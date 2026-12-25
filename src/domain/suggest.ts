import { byUsefulness, type Catalog } from './exercises';
import { lightWorkout, type Mode } from './lighting';
import { expand, type Region } from './muscles';
import type { DayKey, Exercise, Workout } from './types';

/** With fewer direct exercises than this, helping ones are worth showing too. */
const FEW = 5;
const MOST_HELPERS = 8;

/** Exercises for one muscle, or stretches for it. Cardio is left out, because it only ever helps. */
export function suggest(c: Catalog, r: Region, mode: Mode, recentIds: string[]): { main: Exercise[]; help: Exercise[] } {
  const kind = mode === 'trained' ? 'strength' : 'stretch';
  const main: Exercise[] = [];
  const help: Exercise[] = [];
  for (const e of c.all()) {
    const strength = e.kind === kind ? expand(e.muscles).get(r) ?? 0 : 0;
    if (strength >= 1) main.push(e);
    else if (strength > 0) help.push(e);
  }
  const order = byUsefulness(recentIds);
  return { main: main.sort(order), help: main.length < FEW ? help.sort(order).slice(0, MOST_HELPERS) : [] };
}

/** The last day a muscle was worked, or stretched, directly. */
export function lastWorked(ws: Workout[], r: Region, mode: Mode, c: Catalog): DayKey | null {
  const days = ws.filter((w) => lightWorkout(w, mode, c).get(r)?.part === 'main').map((w) => w.day);
  return days.sort().at(-1) ?? null;
}
