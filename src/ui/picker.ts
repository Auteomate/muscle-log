import { agoLabel } from '../domain/dates';
import { search } from '../domain/exercises';
import { recentExerciseIds } from '../domain/logging';
import type { Exercise } from '../domain/types';
import type { App } from './app';
import { h } from './dom';

/** More than this is a list nobody scrolls. */
const SHOWN = 100;

/** The exercise search, over the logging screen. `pick` runs once an exercise is chosen. */
export function openPicker(app: App, root: HTMLElement, pick: (e: Exercise) => void): void {
  const recentIds = recentExerciseIds(app.data.workouts, 30);
  let stretchesOnly = false;

  const box = h('input', { type: 'search', placeholder: 'Search exercises', autocomplete: 'off', 'aria-label': 'Search exercises', oninput: () => draw() });
  const filter = h('button', { type: 'button', class: 'quiet filter', onclick: () => { stretchesOnly = !stretchesOnly; draw(); } }, 'Stretches only');
  const results = h('div', { class: 'scroll' });
  const el = h('section', { class: 'layer picker', 'aria-label': 'Choose an exercise' },
    h('header', { class: 'layer-top' }, h('h2', {}, 'Choose an exercise'),
      h('button', { type: 'button', class: 'quiet', onclick: () => close() }, 'Close')),
    h('div', { class: 'picker-search' }, box, filter),
    results);

  const row = (e: Exercise) => {
    const last = app.data.workouts.find((w) => w.entries.some((x) => x.exerciseId === e.id));
    return h('li', {}, h('button', { type: 'button', class: 'result', onclick: () => { close(); pick(e); } },
      h('span', {}, e.name), h('span', { class: 'soft' }, last ? agoLabel(last.day, app.today()) : null)));
  };

  function draw() {
    filter.setAttribute('aria-pressed', String(stretchesOnly));
    const found = search(app.catalog, box.value, { stretchesOnly, recentIds });
    results.scrollTop = 0;
    results.replaceChildren(
      ...(found.length ? [h('ul', {}, ...found.slice(0, SHOWN).map(row))] : [h('p', { class: 'hint' }, 'No exercise in the list matches that.')]),
      ...(found.length > SHOWN ? [h('p', { class: 'hint soft' }, `Showing ${SHOWN} of ${found.length}. Type more of the name to narrow it down.`)] : []),
    );
  }

  draw();
  root.append(el);
  const close = app.pushLayer(() => el.remove());
}
