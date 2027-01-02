import type { DayKey, Entry, SetEntry, SetType, Workout } from './types';

export function duration(seconds: number): string {
  if (seconds < 120) return `${seconds} sec`;
  const rest = seconds % 60;
  return `${Math.floor(seconds / 60)} min${rest ? ` ${rest} sec` : ''}`;
}

const amount = (s: SetEntry) => (s.seconds !== undefined ? duration(s.seconds) : String(s.reps ?? 0));

const allSame = (values: unknown[]) => values.every((v) => v === values[0]);

/** Every set of an exercise in one line, such as '4 × 10, 22 kg' or '10, 10, 9, 8 at 22 kg'. */
export function summarise(e: Entry): string {
  const amounts = e.sets.map(amount);
  const weights = e.sets.map((s) => s.weightKg);
  if (!e.sets.length) return '';
  if (allSame(weights)) {
    const kg = weights[0];
    if (allSame(amounts)) return `${amounts.length} × ${amounts[0]}${kg === undefined ? '' : `, ${kg} kg`}`;
    return amounts.join(', ') + (kg === undefined ? '' : ` at ${kg} kg`);
  }
  return e.sets.map((s, i) => `${amounts[i]} at ${s.weightKg === undefined ? 'bodyweight' : `${s.weightKg} kg`}`).join(', ');
}

/** The most recent earlier day this exercise was done, for showing what to beat. */
export function lastTime(ws: Workout[], exerciseId: string, before: DayKey): { day: DayKey; entry: Entry } | null {
  let best: { day: DayKey; entry: Entry } | null = null;
  for (const w of ws) {
    if (w.day >= before || (best && w.day <= best.day)) continue;
    const entry = w.entries.find((e) => e.exerciseId === exerciseId && e.sets.length);
    if (entry) best = { day: w.day, entry };
  }
  return best;
}

/** What to fill the next set in with: the set before it, or else last time's first set. */
export function nextSet(current: Entry | null, last: Entry | null): Partial<SetEntry> {
  const from = current?.sets.at(-1) ?? last?.sets[0];
  if (!from) return {};
  const { savedAt: _, live: __, ...amounts } = from;
  return amounts;
}

/** Exercises by how recently they were logged, without repeats. */
export function recentExerciseIds(ws: Workout[], limit: number): string[] {
  const newestFirst = [...ws].sort((a, b) => b.day.localeCompare(a.day));
  const ids = new Set(newestFirst.flatMap((w) => [...w.entries].reverse().map((e) => e.exerciseId)));
  return [...ids].slice(0, limit);
}

/** The last set saved as it was done, ignoring sets added to an earlier day by hand. */
export function lastLiveSet(ws: Workout[]): { savedAt: number; day: DayKey } | null {
  let last: { savedAt: number; day: DayKey } | null = null;
  for (const w of ws) for (const e of w.entries) for (const s of e.sets) {
    if (s.live && (!last || s.savedAt > last.savedAt)) last = { savedAt: s.savedAt, day: w.day };
  }
  return last;
}

/** Reads a typed number, taking a comma as a decimal point. Null if it is blank, negative or not a number. */
export function parseNumber(text: string): number | null {
  const t = text.trim().replace(',', '.');
  return /^(\d+\.?\d*|\.\d+)$/.test(t) ? Number(t) : null;
}

const count = (text: string) => {
  const n = parseNumber(text);
  return n !== null && Number.isInteger(n) && n >= 1 ? n : null;
};
/** To the nearest 0.05 kg, which keeps small plates such as 1.25 kg exact. */
const roundKg = (kg: number) => Math.round(kg * 20) / 20;

export type SetAmounts = Omit<SetEntry, 'savedAt' | 'live'>;

/** Checks what was typed for a set before it is saved. */
export function checkSet(
  type: SetType, v: { weight: string; reps: string; seconds: string },
): { ok: true; set: SetAmounts } | { ok: false; message: string } {
  const weight = parseNumber(v.weight);
  if (type === 'weight') {
    const reps = count(v.reps);
    if (weight === null || reps === null) return { ok: false, message: 'Enter the weight and reps.' };
    return { ok: true, set: { weightKg: roundKg(weight), reps } };
  }
  const n = count(type === 'reps' ? v.reps : v.seconds);
  if (n === null) return { ok: false, message: type === 'reps' ? 'Enter the reps.' : 'Enter the time in seconds.' };
  if (weight === null && v.weight.trim()) {
    return { ok: false, message: 'Enter the added weight as a number, or leave it empty.' };
  }
  const added = roundKg(weight ?? 0); // rounded first, so a tiny weight counts as none
  return { ok: true, set: { ...(added > 0 && { weightKg: added }), ...(type === 'reps' ? { reps: n } : { seconds: n }) } };
}

/** One set on its own, such as '22 kg × 10', '8 reps' or '30 sec'. */
export function describeSet(s: SetEntry): string {
  const kg = s.weightKg === undefined ? '' : `${s.weightKg} kg`;
  if (s.seconds !== undefined) return duration(s.seconds) + (kg && ` with ${kg}`);
  return kg ? `${kg} × ${s.reps}` : `${s.reps} rep${s.reps === 1 ? '' : 's'}`;
}

export type NewEntry = Pick<Entry, 'exerciseId' | 'name' | 'type'>;

/** Changes one exercise's entry in a workout, adding it if it isn't there. An entry with no sets and no note is dropped. */
export function editEntry(w: Workout, to: NewEntry, change: (e: Entry) => Entry): Workout {
  const old = w.entries.find((e) => e.exerciseId === to.exerciseId);
  const { exerciseId, name, type } = to;
  const next = change(old ?? { id: crypto.randomUUID(), exerciseId, name, type, sets: [], note: '' });
  const keep = next.sets.length > 0 || next.note !== '';
  if (!old) return keep ? { ...w, entries: [...w.entries, next] } : w;
  return { ...w, entries: w.entries.flatMap((e) => (e !== old ? [e] : keep ? [next] : [])) };
}
