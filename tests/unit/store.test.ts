import { IDBFactory } from 'fake-indexeddb';
import 'fake-indexeddb/auto';
import { beforeEach, expect, test } from 'vitest';
import { openStore, type Snapshot } from '../../src/data/store';
import { w } from './build';

beforeEach(() => { globalThis.indexedDB = new IDBFactory(); });

const custom = { id: 'custom:1', name: 'Band press', kind: 'strength' as const, equipment: null, muscles: { 'mid-chest': 1 } };
const correction = { exerciseId: 'Pullups', muscles: { 'rear-deltoid': 1 } };

test('saved workouts survive reopening', async () => {
  const store = await openStore();
  await store.putWorkout(w('2026-12-25', 'Pullups'));
  await store.putCustom(custom);
  await store.putCorrection(correction);
  const again = await (await openStore()).load();
  expect(again.workouts).toEqual([w('2026-12-25', 'Pullups')]);
  expect(again.custom).toEqual([custom]);
  expect(again.corrections).toEqual([correction]);
});

test('workouts load newest first', async () => {
  const store = await openStore();
  for (const day of ['2026-12-22', '2026-12-25', '2026-12-24']) await store.putWorkout(w(day, 'Pullups'));
  expect((await store.load()).workouts.map((x) => x.day)).toEqual(['2026-12-25', '2026-12-24', '2026-12-22']);
});

test('saving a day with no entries removes it', async () => {
  const store = await openStore();
  await store.putWorkout(w('2026-12-25', 'Pullups'));
  await store.putWorkout(w('2026-12-25'));
  expect((await store.load()).workouts).toEqual([]);
});

test('settings default to glass and no backup, and are remembered', async () => {
  const store = await openStore();
  expect((await store.load()).settings).toEqual({ look: 'glass', lastBackupAt: null });
  await store.putSettings({ look: 'flat', lastBackupAt: 5 });
  expect((await (await openStore()).load()).settings).toEqual({ look: 'flat', lastBackupAt: 5 });
});

test('replaceAll swaps everything but the settings', async () => {
  const store = await openStore();
  await store.putWorkout(w('2026-12-25', 'Pullups'));
  await store.putCustom(custom);
  await store.putSettings({ look: 'flat', lastBackupAt: 5 });
  const next: Snapshot = { workouts: [w('2026-12-20', 'Plank')], custom: [], corrections: [correction] };
  await store.replaceAll(next);
  expect(await store.load()).toEqual({ ...next, settings: { look: 'flat', lastBackupAt: 5 } });
});

test('replaceAll that fails halfway keeps the old data', async () => {
  const store = await openStore();
  await store.putWorkout(w('2026-12-25', 'Pullups'));
  const unstorable = { ...w('2026-12-19', 'Plank'), extra: () => 1 };
  await expect(store.replaceAll({ workouts: [w('2026-12-20', 'Plank'), unstorable], custom: [], corrections: [] })).rejects.toThrow();
  expect((await store.load()).workouts).toEqual([w('2026-12-25', 'Pullups')]);
});
