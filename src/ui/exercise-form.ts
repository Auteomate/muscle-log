import { expand, GROUPS, type Region, regionLabel } from '../domain/muscles';
import type { Exercise, Kind, Muscles } from '../domain/types';
import type { App } from './app';
import { choice, h } from './dom';

type Part = 'main' | 'help' | 'none';
const PARTS = [['main', 'Main'], ['help', 'Helped'], ['none', 'Not used']] as const;
const HELPED = 0.6;

/** The important groups, then every other muscle an exercise can work. */
const SECTIONS: readonly { name: string; regions: readonly Region[] }[] = [
  ...GROUPS,
  { name: 'Traps and neck', regions: ['upper-trapezius', 'levator-scapulae', 'sternocleidomastoid', 'deep-neck'] },
  { name: 'Shoulder blades and ribs', regions: ['infraspinatus', 'teres-minor', 'supraspinatus', 'subscapularis', 'serratus-anterior'] },
  { name: 'Forearms', regions: ['brachioradialis', 'wrist-flexors', 'pronators', 'wrist-extensors'] },
  { name: 'Hips and inner thighs', regions: ['tensor-fasciae-latae', 'iliopsoas', 'sartorius', 'main-adductors', 'gracilis'] },
  { name: 'Shins', regions: ['tibialis-anterior', 'toe-extensors', 'fibularis'] },
];

const partOf = (strength = 0): Part => (strength >= 1 ? 'main' : strength > 0 ? 'help' : 'none');

/**
 * Adds an exercise, edits an added one, or corrects the muscles of a built-in one.
 * Resolves to the saved exercise, or null if the person leaves without saving.
 */
export function openExerciseForm(app: App, root: HTMLElement, o: { edit?: Exercise; name?: string }): Promise<Exercise | null> {
  return new Promise((resolve) => {
    let saved: Exercise | null = null;
    const builtIn = o.edit !== undefined && !o.edit.id.startsWith('custom:');
    const before = expand(o.edit?.muscles ?? {});
    const strengths = new Map(before);
    let kind: Kind = o.edit?.kind ?? 'strength';

    const name = h('input', { type: 'text', 'aria-label': 'Name', autocomplete: 'off', maxLength: 80, value: o.edit?.name ?? o.name ?? '' });
    const kinds = choice('Kind of exercise', 'modes', [['strength', 'Strength'], ['cardio', 'Cardio'], ['stretch', 'Stretch']] as const,
      (k) => { kind = k; kinds.set(k); });
    kinds.set(kind);

    const setPart = (r: Region, part: Part) => {
      const was = before.get(r);
      // A muscle that only helped a little keeps its exact strength unless its part changes.
      strengths.set(r, part === 'main' ? 1 : part === 'none' ? 0 : partOf(was) === 'help' ? was! : HELPED);
    };

    const sections = SECTIONS.map(({ name: group, regions }) => {
      const singles = regions.map((r) => {
        const c = choice(regionLabel(r), 'parts', PARTS, (part) => { setPart(r, part); show(); });
        return { r, c, el: h('div', { class: 'muscle' }, h('span', {}, regionLabel(r)), c.el) };
      });
      const all = choice(group, 'parts', PARTS, (part) => { for (const r of regions) setPart(r, part); show(); });
      const show = () => {
        const parts = regions.map((r) => partOf(strengths.get(r)));
        all.set((parts.every((p) => p === parts[0]) ? parts[0] : '') as Part); // none is on when they differ
        singles.forEach(({ c }, i) => c.set(parts[i]));
      };
      show();
      if (regions.length === 1) return h('div', { class: 'muscle-group' }, h('div', { class: 'muscle' }, h('span', {}, group), all.el));
      const each = h('div', { class: 'singles', hidden: true }, ...singles.map((s) => s.el));
      const toggle = h('button', {
        type: 'button', class: 'expand', 'aria-label': `${group} muscles, one by one`, 'aria-expanded': 'false',
        onclick() { each.hidden = !each.hidden; toggle.setAttribute('aria-expanded', String(!each.hidden)); },
      }, group) as HTMLButtonElement;
      return h('div', { class: 'muscle-group' }, h('div', { class: 'muscle' }, toggle, all.el), each);
    });

    const message = h('p', { class: 'message', role: 'alert' });
    const save = h('button', { type: 'submit', class: 'primary' }, builtIn ? 'Save muscles' : 'Save exercise');

    const el = h('form', {
      class: 'layer exercise-form', noValidate: true,
      async onsubmit(event) {
        event.preventDefault();
        if (save.disabled) return;
        const muscles: Muscles = Object.fromEntries([...strengths].filter(([, s]) => s > 0));
        const title = name.value.trim();
        if (!builtIn && !title) { message.textContent = 'Give the exercise a name.'; return; }
        if (!Object.values(muscles).some((s) => s >= 1)) { message.textContent = 'Choose at least one main muscle.'; return; }
        message.textContent = '';
        save.disabled = true;
        try {
          const next: Exercise = builtIn
            ? { ...o.edit!, muscles }
            : { id: o.edit?.id ?? `custom:${crypto.randomUUID()}`, name: title, kind, equipment: o.edit?.equipment ?? null, muscles };
          await (builtIn ? app.saveCorrection({ exerciseId: next.id, muscles }) : app.saveCustom(next));
          saved = next;
          close();
        } catch (error) {
          console.error(error);
          message.textContent = 'Not saved. Your phone may be out of space.';
          save.textContent = 'Try again';
        } finally {
          save.disabled = false;
        }
      },
    },
    h('header', { class: 'layer-top' }, h('h2', {}, builtIn ? 'Correct muscles' : o.edit ? 'Edit exercise' : 'New exercise'),
      h('button', { type: 'button', class: 'quiet', onclick: () => close() }, 'Cancel')),
    h('div', { class: 'scroll' },
      ...(builtIn
        ? [h('p', {}, o.edit!.name), h('p', { class: 'soft' }, 'This changes how it lights up in past workouts too.')]
        : [h('label', { class: 'field' }, h('span', { class: 'soft' }, 'Name'), name), kinds.el]),
      h('h3', { class: 'panel-heading' }, 'Muscles'),
      h('p', { class: 'soft' }, 'Tap a group’s name to choose its muscles one by one.'),
      ...sections),
    h('footer', { class: 'form-end' }, message, save));

    root.append(el);
    const close = app.pushLayer(() => { el.remove(); resolve(saved); });
  });
}
