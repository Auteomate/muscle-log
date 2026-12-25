import { expect, test } from 'vitest';
import { makeCatalog } from '../../src/domain/exercises';
import { lightWeek, lightWorkout, missedGroups, shownStrength } from '../../src/domain/lighting';
import type { Workout } from '../../src/domain/types';
import { entry, w } from './build';

const c = makeCatalog([], []);
const week = (...ws: Workout[]) => lightWeek(ws, '2026-12-25', 'trained', c);

test('bench press today', () => {
  const l = week(w('2026-12-25', 'Dumbbell_Bench_Press'));
  expect(l.get('mid-chest')).toEqual({ part: 'main', level: 1 });
  expect(l.get('triceps-long-head')).toEqual({ part: 'help', level: 0.6 });
});

test('fades evenly and is gone on day 7', () => {
  expect(week(w('2026-12-22', 'Dumbbell_Bench_Press')).get('mid-chest')!.level).toBeCloseTo(4 / 7);
  expect(week(w('2026-12-19', 'Dumbbell_Bench_Press')).get('mid-chest')!.level).toBeCloseTo(1 / 7);
  expect(week(w('2026-12-18', 'Dumbbell_Bench_Press')).size).toBe(0);
});

test('old main work beats helping today', () =>
  expect(week(w('2026-12-19', 'Triceps_Pushdown'), w('2026-12-25', 'Dumbbell_Bench_Press')).get('triceps-long-head')!.part).toBe('main'));

test('within a part the brightest wins, and nothing adds up', () => {
  const l = week(w('2026-12-25', 'Dumbbell_Bench_Press'), w('2026-12-21', 'Dumbbell_Bench_Press'));
  expect(l.get('mid-chest')).toEqual({ part: 'main', level: 1 });
});

test('cardio only helps', () => {
  const l = week(w('2026-12-25', 'Walking_Treadmill'));
  expect(l.get('rectus-femoris')).toEqual({ part: 'help', level: 0.6 });
  expect(missedGroups(l)).toContain('Quads');
});

test('stretches never count as training', () => {
  const s = w('2026-12-25', 'Hamstring_Stretch');
  expect(week(s).size).toBe(0);
  expect(lightWeek([s], '2026-12-25', 'stretched', c).get('biceps-femoris')!.part).toBe('main');
});

test('training never counts as stretching', () =>
  expect(lightWeek([w('2026-12-25', 'Pullups')], '2026-12-25', 'stretched', c).size).toBe(0));

test('a workout dated tomorrow counts as today', () =>
  expect(week(w('2026-12-26', 'Pullups')).get('latissimus-dorsi')!.level).toBe(1));

test('missed list agrees with the body', () =>
  expect(missedGroups(week(w('2026-12-25', 'Dumbbell_Bench_Press', 'Barbell_Squat')))).toEqual([
    'Shoulders', 'Back', 'Biceps', 'Triceps', 'Abs', 'Obliques', 'Lower back', 'Hamstrings', 'Calves',
  ]));

test('no sets or unknown exercise lights nothing', () =>
  expect(week({ day: '2026-12-25', entries: [entry('Pullups', []), entry('gone')] }).size).toBe(0));

test('one session shows at full strength however old it is', () =>
  expect(lightWorkout(w('2020-01-01', 'Dumbbell_Bench_Press'), 'trained', c).get('mid-chest')).toEqual({ part: 'main', level: 1 }));

test('the faintest light is still visible', () => expect(shownStrength({ part: 'help', level: 0 })).toBeCloseTo(0.2));
