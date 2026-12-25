import type { Settings, Snapshot, Store } from '../data/store';
import { dayOf } from '../domain/dates';
import { type Catalog, makeCatalog } from '../domain/exercises';
import type { Correction, DayKey, Exercise, Workout } from '../domain/types';

export type Screen = 'home' | { log: DayKey; exerciseId?: string };

export interface App {
  readonly data: Snapshot & { settings: Settings };
  readonly catalog: Catalog;
  today(): DayKey;
  /** The workout on a day, empty if nothing was logged. */
  workout(day: DayKey): Workout;
  /** Stores a changed workout, then redraws. Edits run one at a time, so none overwrites another. */
  editWorkout(day: DayKey, change: (w: Workout) => Workout): Promise<void>;
  saveCustom(e: Exercise): Promise<void>;
  saveCorrection(c: Correction): Promise<void>;
  saveSettings(s: Partial<Settings>): Promise<void>;
  replaceAll(s: Snapshot): Promise<void>;
  onChange(fn: () => void): () => void;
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
  const listeners = new Set<() => void>();
  const layers = createLayers();
  let catalog = makeCatalog(data.custom, data.corrections);
  let lastEdit: Promise<unknown> = Promise.resolve();

  const changed = () => {
    catalog = makeCatalog(data.custom, data.corrections);
    for (const fn of listeners) fn();
  };

  const app: App = {
    data,
    get catalog() { return catalog; },
    today: () => dayOf(Date.now()),
    workout: (day) => data.workouts.find((w) => w.day === day) ?? { day, entries: [] },

    editWorkout(day, change) {
      const edit = lastEdit.then(async () => {
        const next = change(app.workout(day));
        await store.putWorkout(next);
        data.workouts = replaceBy(data.workouts, next, (w) => w.day)
          .filter((w) => w.entries.length)
          .sort((a, b) => b.day.localeCompare(a.day));
        changed();
      });
      lastEdit = edit.catch(() => {});
      return edit;
    },
    async saveCustom(e) {
      await store.putCustom(e);
      data.custom = replaceBy(data.custom, e, (x) => x.id);
      changed();
    },
    async saveCorrection(c) {
      await store.putCorrection(c);
      data.corrections = replaceBy(data.corrections, c, (x) => x.exerciseId);
      changed();
    },
    async saveSettings(s) {
      const settings = { ...data.settings, ...s };
      await store.putSettings(settings);
      data.settings = settings;
      changed();
    },
    async replaceAll(s) {
      await store.replaceAll(s);
      Object.assign(data, s);
      changed();
    },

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
    if (app.today() !== day) { day = app.today(); changed(); }
  };
  document.addEventListener('visibilitychange', checkDay);
  window.addEventListener('focus', checkDay);

  return app;
}
