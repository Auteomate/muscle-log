import { expect, test } from 'vitest';
import flatBody from '../../src/data-gen/flat-body.json';
import { defaultSetType, makeCatalog, search } from '../../src/domain/exercises';
import { expand, FLAT_FALLBACK, GROUPS, REGIONS, regionLabel, sideOf } from '../../src/domain/muscles';

const c = makeCatalog([], []);
const FLAT_SHAPES = new Set([...flatBody.front.regions, ...flatBody.back.regions].map((r) => r.id));

test('list is complete', () => {
  expect(c.all()).toHaveLength(897);
  expect(c.all().filter((e) => e.kind === 'stretch')).toHaveLength(121);
  expect(c.all().filter((e) => e.kind === 'cardio')).toHaveLength(35);
  expect(c.all().filter((e) => e.common)).toHaveLength(124);
});

test('every stored muscle is a known region', () => {
  expect(REGIONS).toHaveLength(63);
  for (const e of c.all()) for (const r of Object.keys(e.muscles)) expect(REGIONS).toContain(r);
});

test('every group is made of known regions', () => {
  expect(GROUPS.map((g) => g.name)).toEqual([
    'Chest', 'Shoulders', 'Back', 'Biceps', 'Triceps', 'Abs', 'Obliques', 'Lower back', 'Glutes', 'Quads', 'Hamstrings', 'Calves',
  ]);
  for (const g of GROUPS) for (const r of g.regions) expect(REGIONS).toContain(r);
});

test('expand turns groups into regions, strongest wins', () => {
  const m = expand({ triceps: 0.6, 'triceps-long-head': 1 });
  expect([m.get('triceps-long-head'), m.get('triceps-medial-head')]).toEqual([1, 0.6]);
});

test('every region shows on Flat, itself or by fallback', () => {
  for (const r of REGIONS) expect(FLAT_SHAPES.has(FLAT_FALLBACK[r] ?? r), r).toBe(true);
});

test('a fallback never crosses from one group to another', () => {
  const g = (r: string) => GROUPS.find((x) => x.regions.includes(r))?.name;
  for (const [from, to] of Object.entries(FLAT_FALLBACK)) expect(g(to), from).toBe(g(from));
});

test('muscles have plain names', () => {
  expect(regionLabel('mid-chest')).toBe('Middle chest');
  expect(regionLabel('teres-major')).toBe('Teres major');
});

test.each([
  ['Dumbbell_Bench_Press', 'weight'], ['Pullups', 'reps'], ['Parallel_Bar_Dip', 'reps'],
  ['Plank', 'time'], ['Walking_Treadmill', 'time'], ['Hamstring_Stretch', 'time'],
])('%s starts as %s', (id, type) => expect(defaultSetType(c.get(id)!)).toBe(type));

test('search is forgiving and puts recent first', () => {
  const all = { stretchesOnly: false, recentIds: [] as string[] };
  expect(search(c, 'pull ups', all).map((e) => e.id)).toContain('Pullups');
  expect(search(c, 'BENCH  press, dumbbell', all).map((e) => e.id)).toContain('Dumbbell_Bench_Press');
  expect(search(c, 'bench', { stretchesOnly: false, recentIds: ['Machine_Bench_Press'] })[0].id).toBe('Machine_Bench_Press');
  expect(search(c, '', { stretchesOnly: true, recentIds: [] }).every((e) => e.kind === 'stretch')).toBe(true);
  expect(search(c, 'zzzz', all)).toEqual([]);
});

test('search puts well-known exercises above obscure ones', () => {
  const found = search(c, 'squat', { stretchesOnly: false, recentIds: [] }).map((e) => !!e.common);
  expect(found[0]).toBe(true);
  expect(found.lastIndexOf(true)).toBeLessThan(found.indexOf(false));
});

test('a correction replaces the muscles, an added exercise joins the list', () => {
  const corrected = makeCatalog([], [{ exerciseId: 'Pullups', muscles: { 'rear-deltoid': 1 } }]);
  expect(corrected.get('Pullups')!.muscles).toEqual({ 'rear-deltoid': 1 });
  expect(c.get('Pullups')!.muscles['latissimus-dorsi']).toBe(1);
  const mine = { id: 'custom:1', name: 'Band press', kind: 'strength' as const, equipment: null, muscles: { 'mid-chest': 1 } };
  expect(makeCatalog([mine], []).get('custom:1')).toEqual(mine);
});

test.each([
  ['Pullups', 'back'], ['Seated_Cable_Rows', 'back'], ['Triceps_Pushdown', 'back'], ['Barbell_Deadlift', 'back'],
  ['Barbell_Squat', 'front'], ['Dumbbell_Bench_Press', 'front'], ['Side_Lateral_Raise', 'front'],
])('%s shows best from the %s', (id, side) =>
  expect(sideOf(Object.entries(c.get(id)!.muscles).filter(([, s]) => s === 1).map(([r]) => r))).toBe(side));
