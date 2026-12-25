import type { Entry, SetEntry } from './types';

function duration(seconds: number): string {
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
