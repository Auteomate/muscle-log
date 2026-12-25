import { IDBFactory } from 'fake-indexeddb';
import 'fake-indexeddb/auto';
import { beforeEach, expect, test } from 'vitest';
import { openStore, type Settings, type Snapshot, type Store } from '../../src/data/store';
import type { Workout } from '../../src/domain/types';
import { w } from './build';

beforeEach(() => { globalThis.indexedDB = new IDBFactory(); });

const put = (store: Store, workout: Workout) => store.editWorkout(workout.day, () => workout);

const custom = { id: 'custom:1', name: 'Band press', kind: 'strength' as const, equipment: null, muscles: { 'mid-chest': 1 } };
const correction = { exerciseId: 'Pullups', muscles: { 'rear-deltoid': 1 } };

test('saved workouts survive reopening', async () => {
  const store = await openStore();
  await put(store, w('2026-12-25', 'Pullups'));
  await store.putCustom(custom);
  await store.putCorrection(correction);
  const again = await (await openStore()).load();
  expect(again.workouts).toEqual([w('2026-12-25', 'Pullups')]);
  expect(again.custom).toEqual([custom]);
  expect(again.corrections).toEqual([correction]);
});

test('workouts load newest first', async () => {
  const store = await openStore();
  for (const day of ['2026-12-22', '2026-12-25', '2026-12-24']) await put(store, w(day, 'Pullups'));
  expect((await store.load()).workouts.map((x) => x.day)).toEqual(['2026-12-25', '2026-12-24', '2026-12-22']);
});

test('saving a day with no entries removes it', async () => {
  const store = await openStore();
  await put(store, w('2026-12-25', 'Pullups'));
  await put(store, w('2026-12-25'));
  expect((await store.load()).workouts).toEqual([]);
});

test('settings default to flat, 7 days and no backup, and are remembered', async () => {
  const store = await openStore();
  expect((await store.load()).settings).toEqual({ look: 'flat', fadeDays: 7, lastBackupAt: null });
  await store.putSettings({ look: 'glass', fadeDays: 14, lastBackupAt: 5 });
  expect((await (await openStore()).load()).settings).toEqual({ look: 'glass', fadeDays: 14, lastBackupAt: 5 });
});

test('replaceAll swaps everything but the settings', async () => {
  const store = await openStore();
  await put(store, w('2026-12-25', 'Pullups'));
  await store.putCustom(custom);
  await store.putSettings({ look: 'glass', fadeDays: 14, lastBackupAt: 5 });
  const next: Snapshot = { workouts: [w('2026-12-20', 'Plank')], custom: [], corrections: [correction] };
  await store.replaceAll(next);
  expect(await store.load()).toEqual({ ...next, settings: { look: 'glass', fadeDays: 14, lastBackupAt: 5 } });
});

test('replaceAll that fails halfway keeps the old data', async () => {
  const store = await openStore();
  await put(store, w('2026-12-25', 'Pullups'));
  const unstorable = { ...w('2026-12-19', 'Plank'), extra: () => 1 };
  await expect(store.replaceAll({ workouts: [w('2026-12-20', 'Plank'), unstorable], custom: [], corrections: [] })).rejects.toThrow();
  expect((await store.load()).workouts).toEqual([w('2026-12-25', 'Pullups')]);
});

test('an edit applies to what is stored, not to what this page last saw', async () => {
  const [one, two] = [await openStore(), await openStore()];
  await put(one, w('2026-12-25', 'Pullups'));
  const saved = await two.editWorkout('2026-12-25', (x) => ({ ...x, entries: [...x.entries, ...w('2026-12-25', 'Plank').entries] }));
  expect(saved.entries.map((e) => e.exerciseId)).toEqual(['Pullups', 'Plank']);
  expect((await one.load()).workouts).toEqual([saved]);
});

test('an edit that fails keeps the old workout', async () => {
  const store = await openStore();
  await put(store, w('2026-12-25', 'Pullups'));
  await expect(store.editWorkout('2026-12-25', () => { throw new Error('no'); })).rejects.toThrow('no');
  await expect(store.editWorkout('2026-12-25', (x) => ({ ...x, extra: () => 1 }))).rejects.toThrow();
  expect((await store.load()).workouts).toEqual([w('2026-12-25', 'Pullups')]);
});

test('settings saved before the fade could be chosen still load', async () => {
  const store = await openStore();
  await store.putSettings({ look: 'glass', lastBackupAt: 5 } as Settings);
  expect((await store.load()).settings).toEqual({ look: 'glass', fadeDays: 7, lastBackupAt: 5 });
});
