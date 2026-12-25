import { expect, test } from 'vitest';
import { summarise } from '../../src/domain/logging';
import type { SetEntry, SetType } from '../../src/domain/types';
import { entry } from './build';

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
