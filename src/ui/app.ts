import type { Settings, Snapshot, Store } from '../data/store';
import { dayOf } from '../domain/dates';
import { type Catalog, makeCatalog } from '../domain/exercises';
import type { Correction, DayKey, Exercise, Workout } from '../domain/types';
import { createNotes, type Notes } from './notes';

export type Screen = 'home' | { log: DayKey; exerciseId?: string };

export interface App {
  readonly data: Snapshot & { settings: Settings };
  readonly catalog: Catalog;
  readonly notes: Notes;
  today(): DayKey;
  /** The workout on a day, empty if nothing was logged. */
  workout(day: DayKey): Workout;
  /** Stores a changed workout, then redraws. Edits run one at a time, so none overwrites another. */
  editWorkout(day: DayKey, change: (w: Workout) => Workout): Promise<void>;
  saveCustom(e: Exercise): Promise<void>;
  saveCorrection(c: Correction): Promise<void>;
  saveSettings(s: Partial<Settings>): Promise<void>;
  replaceAll(s: Snapshot): Promise<void>;
  /** `outside` is true when the change didn't come from this screen: a new day, or another open copy of the app. */
  onChange(fn: (outside: boolean) => void): () => void;
  open(screen: Screen): void;
  /** Adds a layer that the phone's back button closes. Returns a function that closes it from the app. */
  pushLayer(close: () => void): () => void;
}

const replaceBy = <T>(items: T[], item: T, key: (item: T) => string) => [...items.filter((x) => key(x) !== key(item)), item];

/**
 * Keeps one browser history entry per open layer, so the phone's back button closes the top one.
 * Moving back through history is slow to take effect, so changes are caught up with afterwards.
 */
function createLayers() {
  const layers: (() => void)[] = [];
  let depth: number = history.state?.depth ?? 0; // left over if the page was reloaded with a layer open
  let goingBack = false;
  let queued = false;

  const catchUp = () => {
    queued = false;
    if (goingBack) return;
    while (depth < layers.length) history.pushState({ depth: ++depth }, '');
    if (depth > layers.length) {
      goingBack = true;
      history.go(layers.length - depth);
    }
  };
  const later = () => { if (!queued) { queued = true; queueMicrotask(catchUp); } };

  const closeTo = (count: number) => { while (layers.length > count) layers.pop()!(); };

  window.addEventListener('popstate', () => {
    depth = history.state?.depth ?? 0;
    if (goingBack) goingBack = false;
    else closeTo(depth);
    later();
  });
  later();

  return {
    push(close: () => void): () => void {
      layers.push(close);
      later();
      return () => {
        const i = layers.indexOf(close);
        if (i >= 0) { closeTo(i); later(); }
      };
    },
    closeAll() { closeTo(0); later(); },
  };
}

export async function createApp(store: Store, showLog: (app: App, day: DayKey, exerciseId?: string) => void): Promise<App> {
  const data = await store.load();
  const listeners = new Set<(outside: boolean) => void>();
  const layers = createLayers();
  let catalog = makeCatalog(data.custom, data.corrections);
  const copies = 'BroadcastChannel' in window ? new BroadcastChannel('muscle-log') : null;
  let last: Promise<unknown> = Promise.resolve();

  /** Runs one thing at a time, so nothing works from data that is about to change. */
  const inTurn = <T>(work: () => Promise<T>): Promise<T> => {
    const done = last.then(work);
    last = done.catch(() => {});
    return done;
  };

  /** Stores something, then brings this copy of the app and any other up to date. */
  const save = (work: () => Promise<void>) => inTurn(async () => {
    await work();
    changed();
    copies?.postMessage('changed');
  });

  /** Picks up what another open copy of the app has stored. */
  const reload = () => void inTurn(async () => {
    const stored = await store.load();
    if (JSON.stringify(stored) === JSON.stringify(data)) return;
    Object.assign(data, stored);
    changed(true);
  }).catch(console.error);

  const changed = (outside = false) => {
    catalog = makeCatalog(data.custom, data.corrections);
    for (const fn of listeners) fn(outside);
  };

  const app: App = {
    data,
    get catalog() { return catalog; },
    today: () => dayOf(Date.now()),
    workout: (day) => data.workouts.find((w) => w.day === day) ?? { day, entries: [] },

    notes: createNotes((day, change) => app.editWorkout(day, change), () => changed()),

    editWorkout: (day, change) => save(async () => {
      const next = await store.editWorkout(day, change);
      data.workouts = replaceBy(data.workouts, next, (w) => w.day)
        .filter((w) => w.entries.length)
        .sort((a, b) => b.day.localeCompare(a.day));
    }),
    saveCustom: (e) => save(async () => {
      await store.putCustom(e);
      data.custom = replaceBy(data.custom, e, (x) => x.id);
    }),
    saveCorrection: (c) => save(async () => {
      await store.putCorrection(c);
      data.corrections = replaceBy(data.corrections, c, (x) => x.exerciseId);
    }),
    saveSettings: (s) => save(async () => {
      const settings = { ...data.settings, ...s };
      await store.putSettings(settings);
      data.settings = settings;
    }),
    replaceAll: (s) => save(async () => {
      await store.replaceAll(s);
      Object.assign(data, s);
    }),

    onChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    open(screen) {
      layers.closeAll();
      if (screen !== 'home') showLog(app, screen.log, screen.exerciseId);
    },
    pushLayer: layers.push,
  };

  // The app may be left open overnight, so notice when it comes back on another day.
  let day = app.today();
  const checkDay = () => {
    if (app.today() !== day) { day = app.today(); changed(true); }
  };
  document.addEventListener('visibilitychange', () => {
    checkDay();
    if (!document.hidden) reload(); // a copy in the background may have missed a message
  });
  window.addEventListener('focus', checkDay);

  if (copies) copies.onmessage = reload;

  return app;
}
