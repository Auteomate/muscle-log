import { expect, test } from 'vitest';
import { makeCatalog } from '../../src/domain/exercises';
import { lastWorked, suggest } from '../../src/domain/suggest';
import type { Exercise } from '../../src/domain/types';
import { w } from './build';

const c = makeCatalog([], []);
const ids = (l: Exercise[]) => l.map((e) => e.id);

test('recent first, then well-known, then the rest', () => {
  const { main, help } = suggest(c, 'mid-chest', 'trained', ['Machine_Bench_Press']);
  expect(main).toHaveLength(65);
  expect(main[0].id).toBe('Machine_Bench_Press');
  expect(help).toEqual([]);
  const rest = main.slice(1).map((e) => !!e.common);
  expect(rest).toContain(true);
  expect(rest.lastIndexOf(true)).toBeLessThan(rest.indexOf(false));
});

test('a muscle nothing trains directly shows what helps', () => {
  const s = suggest(c, 'pectoralis-minor', 'trained', []);
  expect(s.main).toEqual([]);
  expect(s.help).toHaveLength(8);
});

test('the stretched view offers only stretches, and the trained view never does', () => {
  const s = suggest(c, 'biceps-femoris', 'stretched', []);
  expect(ids(s.main)).toContain('Hamstring_Stretch');
  expect(s.main.every((e) => e.kind === 'stretch')).toBe(true);
  expect(suggest(c, 'biceps-femoris', 'trained', []).main.every((e) => e.kind === 'strength')).toBe(true);
});

test('cardio is never suggested', () => {
  const { main, help } = suggest(c, 'soleus', 'trained', ['Walking_Treadmill']);
  expect([...main, ...help].some((e) => e.kind === 'cardio')).toBe(false);
});

test('an added exercise saved with a group name is offered', () => {
  const mine: Exercise = { id: 'custom:1', name: 'Band press', kind: 'strength', equipment: null, muscles: { triceps: 1 } };
  expect(ids(suggest(makeCatalog([mine], []), 'triceps-long-head', 'trained', []).main)).toContain('custom:1');
});

test('last worked ignores days it only helped', () => {
  const ws = [w('2026-12-24', 'Dumbbell_Bench_Press'), w('2026-12-20', 'Triceps_Pushdown'), w('2026-12-10', 'Triceps_Pushdown')];
  expect(lastWorked(ws, 'triceps-long-head', 'trained', c)).toBe('2026-12-20');
  expect(lastWorked(ws, 'soleus', 'trained', c)).toBeNull();
  expect(lastWorked(ws, 'triceps-long-head', 'stretched', c)).toBeNull();
});
