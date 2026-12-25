import { agoLabel } from '../domain/dates';
import type { Exercise } from '../domain/types';
import type { App } from './app';
import { h } from './dom';

/** One exercise to choose, with how long ago it was last done. */
export function exerciseRow(app: App, e: Exercise, onclick: () => void): HTMLElement {
  const last = app.data.workouts.find((w) => w.entries.some((x) => x.exerciseId === e.id));
  return h('li', {}, h('button', { type: 'button', class: 'result', onclick },
    h('span', {}, e.name), h('span', { class: 'soft' }, last ? agoLabel(last.day, app.today()) : null)));
}
