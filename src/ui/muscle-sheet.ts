import { agoLabel, liveDay } from '../domain/dates';
import type { Mode } from '../domain/lighting';
import { lastLiveSet, recentExerciseIds } from '../domain/logging';
import { type Region, regionLabel } from '../domain/muscles';
import { lastWorked, suggest } from '../domain/suggest';
import type { Exercise } from '../domain/types';
import type { App } from './app';
import { h } from './dom';
import { exerciseRow } from './exercise-row';

const FIRST = 8;

const WORDS = {
  trained: { last: 'Last worked directly', never: 'Not worked directly yet', main: 'Works it directly', help: 'Helps work it', none: 'No exercises in the list for this muscle.' },
  stretched: { last: 'Last stretched', never: 'Not stretched yet', main: 'Stretches for it', help: 'Also stretches it', none: 'No stretches in the list for this muscle.' },
};

/** What to do for a tapped muscle, over the panel of the body screen. */
export function openMuscleSheet(app: App, root: HTMLElement, o: { region: Region; mode: Mode; onClose(): void }) {
  const words = WORDS[o.mode];
  const title = h('h2', { tabIndex: -1 });
  const sub = h('p', { class: 'soft' });
  const list = h('div', { class: 'scroll' });
  const el = h('section', { class: 'muscle-sheet', 'aria-label': 'Exercises for this muscle' },
    h('header', { class: 'layer-top' }, h('div', {}, title, sub),
      h('button', { type: 'button', class: 'quiet', onclick: () => close() }, 'Close')),
    list);

  const start = (e: Exercise) => app.open({ log: liveDay(Date.now(), lastLiveSet(app.data.workouts)), exerciseId: e.id });
  const rows = (items: Exercise[]) => h('ul', {}, ...items.map((e) => exerciseRow(app, e, () => start(e))));

  function show(r: Region) {
    const day = lastWorked(app.data.workouts, r, o.mode, app.catalog);
    title.textContent = regionLabel(r);
    sub.textContent = day ? `${words.last} ${agoLabel(day, app.today()).toLowerCase()}` : words.never;

    const { main, help } = suggest(app.catalog, r, o.mode, recentExerciseIds(app.data.workouts, 30));
    const mainRows = h('div', {}, rows(main.slice(0, FIRST)));
    if (main.length > FIRST) {
      mainRows.append(h('button', { type: 'button', class: 'quiet show-all', onclick: () => mainRows.replaceChildren(rows(main)) }, `Show all ${main.length}`));
    }
    list.replaceChildren(
      ...(main.length ? [h('h3', { class: 'panel-heading' }, words.main), mainRows] : []),
      ...(help.length ? [h('h3', { class: 'panel-heading' }, words.help), rows(help)] : []),
      ...(main.length || help.length ? [] : [h('p', { class: 'hint' }, words.none)]),
    );
    list.scrollTop = 0;
    title.focus({ preventScroll: true });
  }

  root.append(el);
  const close = app.pushLayer(() => { el.remove(); o.onClose(); });
  show(o.region);
  return { show, close };
}
