import { expect, test } from 'vitest';
import { checkSet, lastLiveSet, lastTime, nextSet, parseNumber, recentExerciseIds, summarise } from '../../src/domain/logging';
import type { SetEntry, SetType, Workout } from '../../src/domain/types';
import { entry, set } from './build';

const sum = (type: SetType, ...sets: Partial<SetEntry>[]) =>
  summarise(entry('x', sets.map((s) => ({ savedAt: 0, live: true, ...s })), { type }));
const kg = (reps: number, weightKg: number) => ({ reps, weightKg });

test('sets that all match', () => expect(sum('weight', kg(10, 22), kg(10, 22), kg(10, 22), kg(10, 22))).toBe('4 × 10, 22 kg'));
test('different reps at one weight', () => expect(sum('weight', kg(10, 22), kg(10, 22), kg(9, 22), kg(8, 22))).toBe('10, 10, 9, 8 at 22 kg'));
test('different weights', () => expect(sum('weight', kg(12, 20), kg(10, 22.5))).toBe('12 at 20 kg, 10 at 22.5 kg'));
test('holds', () => expect(sum('time', { seconds: 30 }, { seconds: 30 })).toBe('2 × 30 sec'));
test('different holds', () => expect(sum('time', { seconds: 45 }, { seconds: 30 })).toBe('45 sec, 30 sec'));
test('bodyweight', () => {
  expect(sum('reps', { reps: 8 }, { reps: 8 })).toBe('2 × 8');
  expect(sum('reps', { reps: 8 }, { reps: 6 })).toBe('8, 6');
});
test('weight added to some bodyweight sets', () =>
  expect(sum('reps', { reps: 8 }, kg(6, 5))).toBe('8 at bodyweight, 6 at 5 kg'));
test('long times read in minutes', () => {
  expect(sum('time', { seconds: 1200 })).toBe('1 × 20 min');
  expect(sum('time', { seconds: 150 })).toBe('1 × 2 min 30 sec');
});

const at = (s: string) => new Date(s).getTime();
const history: Workout[] = [
  { day: '2026-12-24', entries: [entry('Pullups', [set()]), entry('Plank', [set()])] },
  { day: '2026-12-22', entries: [entry('Pullups', [set({ reps: 5 })]), entry('Barbell_Squat', [])] },
];

test.each([
  ['22,5', 22.5], [' 22.5 ', 22.5], ['0', 0], ['.5', 0.5], ['', null], ['-3', null], ['ten', null], ['1e3', null], ['5 5', null],
])('%j is read as %s', (text, n) => expect(parseNumber(text)).toBe(n));

const v = (weight: string, reps: string, seconds = '') => ({ weight, reps, seconds });
test.each([['1.25', 1.25], ['22.3', 22.3], ['22.33', 22.35]])('%s kg is saved as %s', (typed, weightKg) =>
  expect(checkSet('weight', v(typed, '10'))).toEqual({ ok: true, set: { weightKg, reps: 10 } }));
test.each(['0', '0.02'])('%s kg of added weight is none', (typed) =>
  expect(checkSet('reps', v(typed, '8'))).toEqual({ ok: true, set: { reps: 8 } }));
test('the smallest added weight is 0.05 kg', () =>
  expect(checkSet('reps', v('0.03', '8'))).toEqual({ ok: true, set: { weightKg: 0.05, reps: 8 } }));
test('a set with no reps is refused', () => {
  expect(checkSet('weight', v('22', ''))).toEqual({ ok: false, message: 'Enter the weight and reps.' });
  expect(checkSet('weight', v('', '10'))).toEqual({ ok: false, message: 'Enter the weight and reps.' });
  expect(checkSet('reps', v('', '0'))).toEqual({ ok: false, message: 'Enter the reps.' });
  expect(checkSet('reps', v('', '2.5'))).toEqual({ ok: false, message: 'Enter the reps.' });
  expect(checkSet('time', v('', '10', ''))).toEqual({ ok: false, message: 'Enter the time in seconds.' });
});
test('an empty barbell weight of 0 is allowed', () => expect(checkSet('weight', v('0', '10'))).toMatchObject({ ok: true, set: { weightKg: 0 } }));
test('weighted pull-up keeps its weight', () => {
  expect(checkSet('reps', v('5', '8'))).toEqual({ ok: true, set: { weightKg: 5, reps: 8 } });
  expect(checkSet('reps', v('', '8'))).toEqual({ ok: true, set: { reps: 8 } });
  expect(checkSet('reps', v('0', '8'))).toEqual({ ok: true, set: { reps: 8 } });
  expect(checkSet('reps', v('five', '8'))).toEqual({ ok: false, message: 'Enter the added weight as a number, or leave it empty.' });
});

test('the first set copies last time’s first set', () =>
  expect(nextSet(null, entry('x', [set({ weightKg: 22, reps: 10 }), set({ weightKg: 22, reps: 7 })]))).toEqual({ weightKg: 22, reps: 10 }));
test('later sets copy the one before', () =>
  expect(nextSet(entry('x', [set({ weightKg: 24, reps: 6 })]), entry('x', [set({ weightKg: 22, reps: 10 })]))).toEqual({ weightKg: 24, reps: 6 }));
test('nothing to copy the first time', () => expect(nextSet(null, null)).toEqual({}));

test('lastTime ignores the day being edited and later days', () => {
  expect(lastTime(history, 'Pullups', '2026-12-25')!.day).toBe('2026-12-24');
  expect(lastTime(history, 'Pullups', '2026-12-24')!.day).toBe('2026-12-22');
  expect(lastTime(history, 'Pullups', '2026-12-22')).toBeNull();
});
test('lastTime skips a day with no sets', () => expect(lastTime(history, 'Barbell_Squat', '2026-12-25')).toBeNull());

test('recent exercises, newest first, without repeats', () => {
  expect(recentExerciseIds(history, 10)).toEqual(['Plank', 'Pullups', 'Barbell_Squat']);
  expect(recentExerciseIds(history, 2)).toEqual(['Plank', 'Pullups']);
});

test('lastLiveSet ignores sets added to an earlier day', () => {
  const now = at('2026-12-25T10:00');
  const ws: Workout[] = [
    { day: '2026-12-25', entries: [entry('Plank', [set({ savedAt: now })])] },
    { day: '2026-12-20', entries: [entry('Plank', [set({ savedAt: now + 60_000, live: false })])] },
  ];
  expect(lastLiveSet(ws)).toEqual({ savedAt: now, day: '2026-12-25' });
  expect(lastLiveSet([])).toBeNull();
});
