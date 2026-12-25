import { attachSwipe } from '../body/gestures';
import { COLOURS } from '../body/view';
import { agoLabel, liveDay, longDate } from '../domain/dates';
import { lightRecent, lightWorkout, missedGroups, type Mode } from '../domain/lighting';
import { lastLiveSet, summarise } from '../domain/logging';
import type { Region } from '../domain/muscles';
import type { DayKey, Entry, Workout } from '../domain/types';
import type { App } from './app';
import { createBodyPane } from './body-pane';
import { choice, h, icon } from './dom';
import { openMenu } from './menu';
import { openMuscleSheet } from './muscle-sheet';

/** Tendons and rib muscles that nothing in the list trains, so tapping them does nothing. */
const NOT_TRAINED = new Set<Region>(['iliotibial-band', 'achilles-tendon', 'intercostals']);

const heading = (text: string) => h('h2', { class: 'panel-heading' }, text);

export function createHome(app: App, root: HTMLElement): HTMLElement {
  /** The session on show, or null for the past days together. */
  let shown: DayKey | null = null;
  let mode: Mode = 'trained';

  const looks = choice('How the body looks', 'looks', [['glass', 'Glass'], ['flat', 'Flat']] as const,
    (look) => void app.saveSettings({ look }).catch(() => {}));
  const modes = choice('What the body shows', 'modes', [['trained', 'Trained'], ['stretched', 'Stretched']] as const,
    (m) => { mode = m; draw(); });

  const title = h('h1');
  const sub = h('p', { class: 'soft' });
  const older = h('button', { type: 'button', 'aria-label': 'Earlier session', onclick: () => step('older') }, icon('left'));
  const newer = h('button', { type: 'button', 'aria-label': 'Later session', onclick: () => step('newer') }, icon('right'));
  const legend = h('p', { class: 'legend soft' });
  const list = h('div', { class: 'panel-body' });
  const body = createBodyPane({ onSwipe: (dir) => { if (!sheet) step(dir); }, onTap: showMuscle });
  const bottom = h('div', { class: 'bottom' });
  let sheet: ReturnType<typeof openMuscleSheet> | null = null;

  const panel = h('section', { class: 'panel' },
    h('div', { class: 'pager' }, older, h('div', { 'aria-live': 'polite' }, title, sub), newer),
    modes.el, legend, list,
    h('button', { type: 'button', class: 'primary', onclick: () => app.open({ log: liveDay(Date.now(), lastLiveSet(app.data.workouts)) }) }, 'Log a workout'));
  attachSwipe(panel, (dir) => step(dir));

  function showMuscle(region: Region) {
    if (NOT_TRAINED.has(region)) return;
    body.select(region);
    if (sheet) sheet.show(region);
    else sheet = openMuscleSheet(app, bottom, { region, mode, onClose() { sheet = null; body.select(null); } });
  }

  /** The past days together first, then every session from the newest. */
  const pages = (): (DayKey | null)[] => [null, ...app.data.workouts.map((w) => w.day)];

  function step(dir: 'older' | 'newer') {
    const all = pages();
    const i = all.indexOf(shown) + (dir === 'older' ? 1 : -1);
    if (i < 0 || i >= all.length) return;
    shown = all[i];
    list.scrollTop = 0;
    draw();
  }

  const rows = (entries: Entry[], day: DayKey) => h('ul', {}, ...entries.map((e) => h('li', {},
    h('button', { type: 'button', class: 'session-row', onclick: () => app.open({ log: day, exerciseId: e.exerciseId }) },
      h('span', {}, app.catalog.get(e.exerciseId)?.name ?? e.name), h('span', { class: 'soft' }, summarise(e))))));

  /** Notes that couldn't be stored. Opening one shows what was typed. */
  const unsavedNotes = () => app.notes.failed().map((d) =>
    h('button', { type: 'button', class: 'session-row unsaved', onclick: () => app.open({ log: d.day, exerciseId: d.exerciseId }) },
      h('span', {}, 'Note not saved'), h('span', {}, d.name)));

  const recent = () => lightRecent(app.data.workouts, app.today(), app.data.settings.fadeDays, mode, app.catalog);

  function recentContent(): (HTMLElement | string)[] {
    if (!app.data.workouts.length) {
      return [h('p', { class: 'first-use' }, 'Log your first workout and the muscles you use will light up here')];
    }
    const missed = missedGroups(recent());
    const days = app.data.settings.fadeDays;
    const when = days === 7 ? 'this week' : `in the past ${days} days`;
    const verb = mode === 'trained' ? 'worked directly' : 'stretched';
    if (!missed.length) return [h('p', {}, `Every important muscle was ${verb} ${when}.`)];
    return [heading(`Not ${verb} ${when}`), h('p', { class: 'missed' }, missed.join(', '))];
  }

  function sessionContent(w: Workout): HTMLElement[] {
    const isStretch = (e: Entry) => app.catalog.get(e.exerciseId)?.kind === 'stretch';
    const stretches = w.entries.filter(isStretch);
    const exercises = w.entries.filter((e) => !isStretch(e));
    if (mode === 'trained') {
      return [
        exercises.length ? rows(exercises, w.day) : h('p', {}, 'No exercises logged.'),
        ...(stretches.length ? [heading('Stretches'), rows(stretches, w.day)] : []),
      ];
    }
    return [
      ...(stretches.length ? [heading('Stretches'), rows(stretches, w.day)] : [h('p', {}, 'No stretches logged.')]),
      ...(exercises.length ? [heading('Exercises'), rows(exercises, w.day)] : []),
    ];
  }

  function draw() {
    const all = pages();
    if (!all.includes(shown)) shown = null; // the session on show was deleted
    const today = app.today();
    const { main, help, labels } = COLOURS[mode];

    looks.set(app.data.settings.look);
    body.setLook(app.data.settings.look);
    modes.set(mode);
    legend.replaceChildren(...[main, help].map((c, i) => {
      const swatch = h('i');
      swatch.style.background = c[1];
      return h('span', {}, swatch, labels[i]);
    }));
    older.disabled = all.indexOf(shown) === all.length - 1;
    newer.disabled = shown === null;

    if (shown === null) {
      title.textContent = `Past ${app.data.settings.fadeDays} days`;
      sub.textContent = `Colours fade over ${app.data.settings.fadeDays} days`;
      list.replaceChildren(...unsavedNotes(), ...recentContent());
      body.paint(recent(), mode);
    } else {
      const w = app.workout(shown);
      title.textContent = longDate(shown);
      sub.textContent = agoLabel(shown, today);
      list.replaceChildren(...unsavedNotes(), ...sessionContent(w));
      body.paint(lightWorkout(w, mode, app.catalog), mode);
    }
  }

  bottom.append(panel);
  app.onChange(() => draw());
  draw();
  return h('main', { class: 'home' }, h('nav', { class: 'top' }, looks.el,
    h('button', { type: 'button', class: 'menu-button', onclick: () => openMenu(app, root) }, 'Menu')), body.el, bottom);
}
