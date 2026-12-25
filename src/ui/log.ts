import { askToPersist } from '../data/store';
import { agoLabel, liveDay, longDate } from '../domain/dates';
import { defaultSetType } from '../domain/exercises';
import { lightWorkout } from '../domain/lighting';
import { describeSet, lastLiveSet, lastTime, nextSet, type SetAmounts, summarise } from '../domain/logging';
import { expand, sideOf } from '../domain/muscles';
import type { DayKey, Entry, Exercise, SetEntry, SetType, Workout } from '../domain/types';
import type { App } from './app';
import { createBodyPane } from './body-pane';
import { ask } from './dialog';
import { choice, h } from './dom';
import { openExerciseForm } from './exercise-form';
import { openPicker } from './picker';
import { setForm } from './set-form';

/** The logging screen, for one day's workout and one exercise at a time. */
export function openLog(app: App, root: HTMLElement, startDay: DayKey, startExercise?: string): void {
  let day = startDay;
  let exerciseId = startExercise ?? app.workout(day).entries.at(-1)?.exerciseId ?? null;
  /** The type chosen on this screen, until a set is saved with it. */
  let chosenType: SetType | null = null;
  let editing: number | null = null;
  let faced: string | null = null;
  let note: HTMLTextAreaElement | null = null;

  const currentLiveDay = () => liveDay(Date.now(), lastLiveSet(app.data.workouts));
  /** True while logging as it happens, false while filling in an earlier day. */
  let live = day === currentLiveDay();

  const entryOf = (w: Workout): Entry | null => w.entries.find((e) => e.exerciseId === exerciseId) ?? null;
  const entry = () => entryOf(app.workout(day));

  const body = createBodyPane();
  body.setLook(app.data.settings.look);
  const date = h('input', {
    type: 'date', 'aria-label': 'Workout date', max: app.today(),
    onclick: () => { try { date.showPicker(); } catch { /* this browser opens it by itself */ } },
    onchange: () => { if (date.value && date.value <= app.today()) void changeDay(date.value); else date.value = day; },
  }) as HTMLInputElement;
  const dateText = h('span', { class: 'log-date' });
  const card = h('div', { class: 'card' });
  const others = h('div', { class: 'others' });
  const add = h('button', { type: 'button', class: 'quiet add', onclick: () => choose() });
  const remove = h('button', { type: 'button', class: 'quiet delete', onclick: () => void deleteExercise() }, 'Delete exercise');
  const scroll = h('div', { class: 'scroll' }, card, add, others, remove);
  const el = h('section', { class: 'layer log', 'aria-label': 'Log a workout' },
    h('header', { class: 'layer-top' },
      h('label', { class: 'date' }, dateText, h('span', { class: 'soft change' }, 'Change date'), date),
      h('button', { type: 'button', class: 'quiet', onclick: () => close() }, 'Done')),
    body.el, scroll);

  function choose() {
    openPicker(app, root, (e) => {
      void saveNote();
      exerciseId = e.id;
      chosenType = null;
      editing = null;
      draw();
      scroll.scrollTop = 0;
    });
  }

  async function changeDay(to: DayKey) {
    await saveNote();
    day = to;
    live = day === currentLiveDay();
    exerciseId = app.workout(day).entries.at(-1)?.exerciseId ?? exerciseId;
    chosenType = null;
    editing = null;
    draw();
  }

  /** Changes this exercise's entry, making one if there isn't one yet. */
  function editEntry(change: (e: Entry) => Entry): Promise<void> {
    const id = exerciseId!;
    const type = currentType();
    const name = app.catalog.get(id)?.name ?? entry()?.name ?? id;
    return app.editWorkout(day, (w) => {
      const old = w.entries.find((e) => e.exerciseId === id);
      const next = change(old ?? { id: crypto.randomUUID(), exerciseId: id, name, type, sets: [], note: '' });
      const keep = next.sets.length > 0 || next.note !== '';
      const entries = old ? w.entries.flatMap((e) => (e !== old ? [e] : keep ? [next] : [])) : keep ? [...w.entries, next] : w.entries;
      return { ...w, entries };
    });
  }

  /** Stores what is in the note box, if it has changed. */
  async function saveNote(): Promise<void> {
    if (!note || !exerciseId || note.value.trim() === (entry()?.note ?? '')) return;
    const text = note.value.trim();
    try {
      await editEntry((e) => ({ ...e, note: text }));
    } catch (error) {
      console.error(error);
      card.querySelector('.note-message')!.textContent = 'Note not saved. It will be tried again with your next set.';
    }
  }

  async function saveSet(amounts: SetAmounts) {
    const type = currentType();
    const dayWas = day;
    if (live) day = currentLiveDay();
    // A note belongs to the workout it was written in, not to a new day that has begun since.
    const text = day === dayWas ? note?.value.trim() ?? '' : entry()?.note ?? '';
    const set: SetEntry = { ...amounts, savedAt: Date.now(), live };
    await editEntry((e) => ({ ...e, type, note: text, sets: [...e.sets, set] }));
    chosenType = null;
    draw();
    card.querySelector('.set-form')?.scrollIntoView({ block: 'nearest' });
    void askToPersist();
  }

  async function deleteExercise() {
    const name = card.querySelector('.exercise-name')!.textContent;
    const sure = await ask({ title: 'Delete this exercise?', body: `${name} and its sets will be removed from this workout.`, confirm: 'Delete' });
    if (!sure) return;
    note = null;
    await app.editWorkout(day, (w) => ({ ...w, entries: w.entries.filter((e) => e.exerciseId !== exerciseId) }));
    exerciseId = app.workout(day).entries.at(-1)?.exerciseId ?? null;
    draw();
  }

  async function editExercise(e: Exercise) {
    await saveNote();
    if (await openExerciseForm(app, root, { edit: e })) { faced = null; draw(); }
  }

  const last = () => (exerciseId ? lastTime(app.data.workouts, exerciseId, day) : null);

  function currentType(): SetType {
    const e = app.catalog.get(exerciseId!);
    return chosenType ?? entry()?.type ?? last()?.entry.type ?? (e ? defaultSetType(e) : 'weight');
  }

  function savedSet(s: SetEntry, i: number): HTMLElement {
    if (editing !== i) {
      return h('li', {}, h('button', { type: 'button', class: 'saved-set', onclick: () => { editing = i; draw(); } },
        h('span', { class: 'soft' }, `Set ${i + 1}`), h('span', {}, describeSet(s)), h('span', { class: 'soft' }, 'Edit')));
    }
    const type: SetType = s.seconds !== undefined ? 'time' : entry()!.type === 'reps' || s.weightKg === undefined ? 'reps' : 'weight';
    const change = async (sets: (old: SetEntry[]) => SetEntry[]) => {
      await editEntry((e) => ({ ...e, sets: sets(e.sets) }));
      editing = null;
      draw();
    };
    return h('li', { class: 'edit-set' },
      h('p', { class: 'soft' }, `Set ${i + 1}`),
      setForm({
        type, kind: app.catalog.get(exerciseId!)?.kind ?? 'strength', from: s, submit: 'Save changes',
        save: (amounts) => change((old) => old.map((x, j) => (j === i ? { ...amounts, savedAt: x.savedAt, live: x.live } : x))),
      }),
      h('div', { class: 'edit-buttons' },
        h('button', { type: 'button', class: 'quiet', onclick: () => void change((old) => old.filter((_, j) => j !== i)) }, 'Delete set'),
        h('button', { type: 'button', class: 'quiet', onclick: () => { editing = null; draw(); } }, 'Cancel')));
  }

  function cardContent(): HTMLElement[] {
    note = null;
    if (!exerciseId) return [h('p', { class: 'hint' }, 'Add an exercise to start this workout.')];
    const e = app.catalog.get(exerciseId);
    const now = entry();
    const before = last();
    const type = currentType();
    const types = choice('What a set records', 'modes', [['weight', 'Weight'], ['reps', 'Reps'], ['time', 'Time']] as const,
      (t) => { chosenType = t; draw(); });
    types.set(type);
    note = h('textarea', { rows: 1, 'aria-label': 'Note', placeholder: 'Note', value: now?.note ?? '', onchange: () => void saveNote() });
    const sets = now?.sets ?? [];
    return [
      h('h2', { class: 'exercise-name' }, e?.name ?? now?.name ?? 'Unknown exercise'),
      h('p', { class: 'last-time soft' }, before
        ? `Last time, ${agoLabel(before.day, app.today()).toLowerCase()}: ${summarise(before.entry)}`
        : 'First time logging this one.'),
      ...(e?.kind === 'strength' ? [types.el] : []),
      ...(sets.length ? [h('ul', { class: 'sets' }, ...sets.map(savedSet))] : []),
      ...(editing === null ? [setForm({ type, kind: e?.kind ?? 'strength', from: nextSet(now, before?.entry ?? null), submit: `Save set ${sets.length + 1}`, save: saveSet })] : []),
      note,
      h('p', { class: 'message note-message' }),
      ...(e ? [h('button', { type: 'button', class: 'link', onclick: () => void editExercise(e) }, e.id.startsWith('custom:') ? 'Edit exercise' : 'Correct muscles')] : []),
    ];
  }

  function draw() {
    const w = app.workout(day);
    date.max = app.today();
    date.value = day;
    dateText.textContent = day === app.today() ? 'Today' : longDate(day);
    card.replaceChildren(...cardContent());
    remove.hidden = !entry();
    add.textContent = w.entries.length || exerciseId ? 'Add another exercise' : 'Add an exercise';

    const rest = w.entries.filter((e) => e.exerciseId !== exerciseId);
    others.replaceChildren(...(rest.length ? [
      h('h3', { class: 'panel-heading' }, 'Also in this workout'),
      h('ul', {}, ...rest.map((e) => h('li', {}, h('button', {
        type: 'button', class: 'session-row',
        onclick: () => { void saveNote(); exerciseId = e.exerciseId; chosenType = null; editing = null; draw(); scroll.scrollTop = 0; },
      }, h('span', {}, app.catalog.get(e.exerciseId)?.name ?? e.name), h('span', { class: 'soft' }, summarise(e)))))),
    ] : []));
    paint();
  }

  /** Turns the 3D body to where the chosen exercise's main muscles are. */
  function face() {
    if (exerciseId === faced) return;
    faced = exerciseId;
    const e = exerciseId && app.catalog.get(exerciseId);
    if (e) body.face(sideOf([...expand(e.muscles)].filter(([, strength]) => strength >= 1).map(([r]) => r)));
  }

  function paint() {
    face();
    const stretching = exerciseId !== null && app.catalog.get(exerciseId)?.kind === 'stretch';
    const mode = stretching ? 'stretched' : 'trained';
    body.paint(lightWorkout(app.workout(day), mode, app.catalog), mode);
  }

  // Leaving the app doesn't take the note box out of focus, so save it then too.
  const onHide = () => { if (document.hidden) void saveNote(); };
  document.addEventListener('visibilitychange', onHide);
  const stopListening = app.onChange(paint);

  root.append(el);
  draw();
  const close = app.pushLayer(() => {
    void saveNote();
    document.removeEventListener('visibilitychange', onHide);
    stopListening();
    body.destroy();
    el.remove();
  });
  if (!exerciseId) choose();
}
