import { askToPersist } from '../data/store';
import { agoLabel, liveDay, longDate } from '../domain/dates';
import { defaultSetType } from '../domain/exercises';
import { lightWorkout } from '../domain/lighting';
import { describeSet, editEntry, lastLiveSet, lastTime, nextSet, type SetAmounts, summarise } from '../domain/logging';
import { expand, sideOf } from '../domain/muscles';
import type { DayKey, Entry, Exercise, SetEntry, SetType } from '../domain/types';
import type { App } from './app';
import { createBodyPane } from './body-pane';
import { ask } from './dialog';
import { choice, h } from './dom';
import { openExerciseForm } from './exercise-form';
import { openPicker } from './picker';
import { type SetForm, setForm } from './set-form';

const NOT_DELETED = 'Not deleted. Try again.';

/** The logging screen, for one day's workout and one exercise at a time. */
export function openLog(app: App, root: HTMLElement, startDay: DayKey, startExercise?: string): void {
  let day = startDay;
  let exerciseId = startExercise ?? app.workout(day).entries.at(-1)?.exerciseId ?? null;
  /** The type chosen on this screen, until a set is saved with it. */
  let chosenType: SetType | null = null;
  let editing: number | null = null;
  let faced: string | null = null;
  /** The boxes for the next set, and which exercise and type they are for. */
  let form: (SetForm & { key: string }) | null = null;

  const currentLiveDay = () => liveDay(Date.now(), lastLiveSet(app.data.workouts));
  /** True while logging as it happens, false while filling in an earlier day. */
  let live = day === currentLiveDay();

  const entry = (): Entry | null => app.workout(day).entries.find((e) => e.exerciseId === exerciseId) ?? null;

  const body = createBodyPane();
  body.setLook(app.data.settings.look);
  const date = h('input', {
    type: 'date', 'aria-label': 'Workout date', max: app.today(),
    onclick: () => { try { date.showPicker(); } catch { /* this browser opens it by itself */ } },
    onchange: () => { if (date.value && date.value <= app.today()) changeDay(date.value); else date.value = day; },
  }) as HTMLInputElement;
  const dateText = h('span', { class: 'log-date' });
  const card = h('div', { class: 'card' });
  const others = h('div', { class: 'others' });
  const add = h('button', { type: 'button', class: 'quiet add', onclick: () => choose() });
  const remove = h('button', { type: 'button', class: 'quiet delete', onclick: () => void deleteExercise() }, 'Delete exercise');
  const deleteMessage = h('p', { class: 'message delete-message', role: 'status' });
  const noteMessage = h('p', { class: 'message note-message', role: 'status' });
  const scroll = h('div', { class: 'scroll' }, card, add, others, remove, deleteMessage);
  const el = h('section', { class: 'layer log', 'aria-label': 'Log a workout' },
    h('header', { class: 'layer-top' },
      h('label', { class: 'date' }, dateText, h('span', { class: 'soft change' }, 'Change date'), date),
      h('button', { type: 'button', class: 'quiet', onclick: () => close() }, 'Done')),
    body.el, scroll);

  function choose() {
    openPicker(app, root, (e) => {
      void app.notes.save();
      exerciseId = e.id;
      chosenType = null;
      editing = null;
      draw();
      scroll.scrollTop = 0;
    });
  }

  function changeDay(to: DayKey) {
    void app.notes.save();
    day = to;
    live = day === currentLiveDay();
    exerciseId = app.workout(day).entries.at(-1)?.exerciseId ?? exerciseId;
    chosenType = null;
    editing = null;
    draw();
  }

  /** If a new day has begun since this screen was opened, moves on to it. What was logged stays where it is. */
  function keepUp() {
    if (!live || day === currentLiveDay()) return false;
    void app.notes.save();
    day = currentLiveDay();
    editing = null;
    draw(true);
    return true;
  }

  const thisExercise = () => ({
    exerciseId: exerciseId!, name: app.catalog.get(exerciseId!)?.name ?? entry()?.name ?? exerciseId!, type: currentType(),
  });

  /** Changes this exercise's entry, making one if there isn't one yet. */
  function changeEntry(to: DayKey, change: (e: Entry) => Entry): Promise<void> {
    const which = thisExercise();
    return app.editWorkout(to, (w) => editEntry(w, which, change));
  }

  async function saveSet(amounts: SetAmounts) {
    const type = currentType();
    const to = live ? currentLiveDay() : day;
    if (to !== day) void app.notes.save(); // a note belongs to the workout it was written in
    const draft = app.notes.draft(to, exerciseId!);
    const set: SetEntry = { ...amounts, savedAt: Date.now(), live };
    await changeEntry(to, (e) => ({ ...e, type, note: draft?.text.trim() ?? e.note, sets: [...e.sets, set] }));
    app.notes.done(draft);
    day = to;
    chosenType = null;
    draw();
    card.querySelector('.set-form')?.scrollIntoView({ block: 'nearest' });
    void askToPersist();
  }

  async function deleteExercise() {
    const { exerciseId: id, name } = thisExercise();
    const sure = await ask({ title: 'Delete this exercise?', body: `${name} and its sets will be removed from this workout.`, confirm: 'Delete' });
    if (!sure) return;
    try {
      await app.editWorkout(day, (w) => ({ ...w, entries: w.entries.filter((e) => e.exerciseId !== id) }));
    } catch (error) {
      console.error(error);
      deleteMessage.textContent = NOT_DELETED;
      return;
    }
    app.notes.done(app.notes.draft(day, id));
    exerciseId = app.workout(day).entries.at(-1)?.exerciseId ?? null;
    editing = null;
    draw();
  }

  async function editExercise(e: Exercise) {
    void app.notes.save();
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
      await changeEntry(day, (e) => ({ ...e, sets: sets(e.sets) }));
      editing = null;
      draw();
    };
    const message = h('p', { class: 'message', role: 'status' });
    async function deleteSet() {
      const e = entry()!;
      if (e.sets.length === 1 && !(app.notes.draft(day, e.exerciseId)?.text ?? e.note).trim()) {
        const body = `It's the only set, so ${thisExercise().name} will be removed from this workout.`;
        if (!await ask({ title: 'Delete this set?', body, confirm: 'Delete' })) return;
      }
      try {
        await change((old) => old.filter((_, j) => j !== i));
      } catch (error) {
        console.error(error);
        message.textContent = NOT_DELETED;
      }
    }
    return h('li', { class: 'edit-set' },
      h('p', { class: 'soft' }, `Set ${i + 1}`),
      setForm({
        type, kind: app.catalog.get(exerciseId!)?.kind ?? 'strength', from: s, submit: 'Save changes',
        save: (amounts) => change((old) => old.map((x, j) => (j === i ? { ...amounts, savedAt: x.savedAt, live: x.live } : x))),
      }).el,
      h('div', { class: 'edit-buttons' },
        h('button', { type: 'button', class: 'quiet', onclick: () => void deleteSet() }, 'Delete set'),
        h('button', { type: 'button', class: 'quiet', onclick: () => { editing = null; draw(); } }, 'Cancel')),
      message);
  }

  /** The boxes for the next set. After a change from outside, boxes that were being filled in stay as they are. */
  function nextSetForm(type: SetType, keepTyped: boolean): HTMLElement {
    const now = entry();
    const key = `${exerciseId} ${type}`;
    const submit = `Save set ${(now?.sets.length ?? 0) + 1}`;
    if (keepTyped && form?.key === key && form.touched()) form.setSubmit(submit);
    else {
      const kind = app.catalog.get(exerciseId!)?.kind ?? 'strength';
      form = { ...setForm({ type, kind, from: nextSet(now, last()?.entry ?? null), submit, save: saveSet }), key };
    }
    return form.el;
  }

  function showNoteMessage() {
    const failed = exerciseId !== null && app.notes.draft(day, exerciseId)?.failed;
    noteMessage.replaceChildren(...(failed ? [
      'Note not saved. Your phone may be out of space. ',
      h('button', { type: 'button', class: 'link', onclick: () => void app.notes.save() }, 'Try again'),
    ] : []));
  }

  function cardContent(keepTyped: boolean): HTMLElement[] {
    if (!exerciseId) return [h('p', { class: 'hint' }, 'Add an exercise to start this workout.')];
    const e = app.catalog.get(exerciseId);
    const now = entry();
    const before = last();
    const type = currentType();
    const types = choice('What a set records', 'modes', [['weight', 'Weight'], ['reps', 'Reps'], ['time', 'Time']] as const,
      (t) => { chosenType = t; draw(); });
    types.set(type);
    const [noteDay, which] = [day, thisExercise()];
    const note: HTMLTextAreaElement = h('textarea', {
      rows: 1, 'aria-label': 'Note', placeholder: 'Note', value: app.notes.draft(day, exerciseId)?.text ?? now?.note ?? '',
      oninput: () => app.notes.typed({ ...which, day: noteDay, text: note.value }),
      onchange: () => void app.notes.save(),
    });
    showNoteMessage();
    const sets = now?.sets ?? [];
    return [
      h('h2', { class: 'exercise-name' }, e?.name ?? now?.name ?? 'Unknown exercise'),
      h('p', { class: 'last-time soft' }, before
        ? `Last time, ${agoLabel(before.day, app.today()).toLowerCase()}: ${summarise(before.entry)}`
        : 'First time logging this one.'),
      ...(e?.kind === 'strength' ? [types.el] : []),
      ...(sets.length ? [h('ul', { class: 'sets' }, ...sets.map(savedSet))] : []),
      ...(editing === null ? [nextSetForm(type, keepTyped)] : []),
      note,
      noteMessage,
      ...(e ? [h('button', { type: 'button', class: 'link', onclick: () => void editExercise(e) }, e.id.startsWith('custom:') ? 'Edit exercise' : 'Correct muscles')] : []),
    ];
  }

  function draw(keepTyped = false) {
    const focused = document.activeElement as HTMLElement | null;
    const w = app.workout(day);
    date.max = app.today();
    date.value = day;
    dateText.textContent = day === app.today() ? 'Today' : longDate(day);
    card.replaceChildren(...cardContent(keepTyped));
    if (keepTyped && focused && card.contains(focused)) focused.focus();
    deleteMessage.textContent = '';
    remove.hidden = !entry();
    add.textContent = w.entries.length || exerciseId ? 'Add another exercise' : 'Add an exercise';

    const rest = w.entries.filter((e) => e.exerciseId !== exerciseId);
    others.replaceChildren(...(rest.length ? [
      h('h3', { class: 'panel-heading' }, 'Also in this workout'),
      h('ul', {}, ...rest.map((e) => h('li', {}, h('button', {
        type: 'button', class: 'session-row',
        onclick: () => { void app.notes.save(); exerciseId = e.exerciseId; chosenType = null; editing = null; draw(); scroll.scrollTop = 0; },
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
  const onVisibility = () => { if (document.hidden) void app.notes.save(); else keepUp(); };
  document.addEventListener('visibilitychange', onVisibility);
  const stopListening = app.onChange((outside) => {
    if (!outside) { paint(); showNoteMessage(); } else if (!keepUp()) { editing = null; draw(true); }
  });

  root.append(el);
  draw();
  const close = app.pushLayer(() => {
    stopListening();
    document.removeEventListener('visibilitychange', onVisibility);
    void app.notes.save(); // if this fails, the body screen says so
    body.destroy();
    el.remove();
  });
  if (!exerciseId) choose();
}
