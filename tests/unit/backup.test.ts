import fs from 'node:fs';
import { expect, test } from 'vitest';
import type { Snapshot } from '../../src/data/store';
import { makeBackup, parseBackup } from '../../src/domain/backup';
import { entry, set } from './build';

const now = new Date('2026-12-25T18:00').getTime();
const DAMAGED = { ok: false, message: 'This file is damaged or incomplete.' };

const snapshot: Snapshot = {
  workouts: [
    { day: '2026-12-25', entries: [
      entry('Dumbbell_Bench_Press', [set({ weightKg: 22.5, reps: 10, savedAt: 1 })], { note: 'Strong 💪 <b>x</b>' }),
      entry('Pullups', [{ reps: 8, savedAt: 2, live: true }], { type: 'reps' }),
    ] },
    { day: '2026-03-03', entries: [entry('Plank', [{ seconds: 60, savedAt: 3, live: false }], { type: 'time' })] },
  ],
  custom: [{ id: 'custom:1', name: 'Band press', kind: 'strength', equipment: null, muscles: { 'mid-chest': 1 } }],
  corrections: [{ exerciseId: 'Pullups', muscles: { 'rear-deltoid': 0.6 } }],
};
const text = makeBackup(snapshot, now).text;
/** The backup with one change made to it. */
const altered = (change: (file: any) => void) => {
  const file = JSON.parse(text);
  change(file);
  return parseBackup(JSON.stringify(file));
};

test('the file name carries the date', () =>
  expect(makeBackup(snapshot, now).filename).toBe('muscle-log-backup-2026-12-25.json'));

test('restores exactly', () =>
  expect(parseBackup(text)).toEqual({
    ok: true, snapshot, summary: { workouts: 2, from: '2026-03-03', to: '2026-12-25' },
  }));

test('cut-short file', () => expect(parseBackup(text.slice(0, -20))).toEqual(DAMAGED));

test.each(['{"hello":1}', '[]', 'null', '"text"'])("another app's file: %s", (other) =>
  expect(parseBackup(other)).toEqual({ ok: false, message: "This isn't a Muscle log backup." }));

test('version 2 is refused', () =>
  expect(altered((f) => { f.version = 2; })).toEqual({
    ok: false, message: 'This backup is from a newer version of the app. Update the app, then try again.',
  }));

test.each<[string, (f: any) => void]>([
  ['reps "ten"', (f) => { f.workouts[0].entries[0].sets[0].reps = 'ten'; }],
  ['a day that does not exist', (f) => { f.workouts[0].day = '2026-02-31'; }],
  ['the same day twice', (f) => { f.workouts[1].day = '2026-12-25'; }],
  ['an unknown set type', (f) => { f.workouts[0].entries[0].type = 'distance'; }],
  ['no entries list', (f) => { delete f.workouts[0].entries; }],
  ['a muscle strength of 7', (f) => { f.custom[0].muscles['mid-chest'] = 7; }],
  ['no corrections list', (f) => { delete f.corrections; }],
  ['a missing version', (f) => { delete f.version; }],
])('%s is refused as damaged', (_, change) => expect(altered(change)).toEqual(DAMAGED));

test('an empty log has no date range', () =>
  expect(parseBackup(makeBackup({ workouts: [], custom: [], corrections: [] }, now).text)).toMatchObject({
    ok: true, summary: { workouts: 0, from: null, to: null },
  }));

// This file stands for backups already on people's phones: later versions must keep reading it.
test('reads the committed v1 sample', () => {
  const parsed = parseBackup(fs.readFileSync(new URL('../fixtures/backup-v1.json', import.meta.url), 'utf8'));
  expect(parsed).toMatchObject({ ok: true, summary: { workouts: 2, from: '2026-12-20', to: '2026-12-25' } });
  if (parsed.ok) {
    expect(parsed.snapshot.workouts[0].entries[0].sets[1]).toEqual({ weightKg: 22.5, reps: 9, savedAt: 1798196520000, live: true });
    expect(parsed.snapshot.custom[0].muscles).toEqual({ 'mid-chest': 1, 'triceps-long-head': 0.6 });
  }
});

test('a file that was never a backup is told apart from a damaged one', () => {
  const not = { ok: false, message: "This isn't a Muscle log backup." };
  const damaged = { ok: false, message: 'This file is damaged or incomplete.' };
  for (const text of ['\u0089PNG\r\n', 'Shopping: eggs', '[1, 2]']) expect(parseBackup(text)).toEqual(not);
  for (const text of ['', '{"app": "muscle-log", "work']) expect(parseBackup(text)).toEqual(damaged);
});
