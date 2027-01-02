import { checkSet, parseNumber, type SetAmounts } from '../domain/logging';
import type { Kind, SetEntry, SetType } from '../domain/types';
import { h } from './dom';

interface Field { el: HTMLElement; input: HTMLInputElement }

function stepper(o: { label: string; name: string; value: string; step: number; min: number; less: string; more: string; placeholder?: string }): Field {
  const input = h('input', {
    type: 'text', inputMode: o.step < 1 ? 'decimal' : 'numeric', autocomplete: 'off', value: o.value,
    'aria-label': o.name, placeholder: o.placeholder ?? '', onfocus: () => input.select(),
  }) as HTMLInputElement;
  const by = (sign: number) => () => {
    const n = parseNumber(input.value);
    const next = n === null ? o.step : n + sign * o.step;
    input.value = String(Number(Math.max(o.min, next).toFixed(2))); // 0.6 - 0.5 isn't exactly 0.1
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const button = (text: string, label: string, sign: number) => h('button', { type: 'button', 'aria-label': label, onclick: by(sign) }, text);
  const el = h('div', { class: 'field' },
    h('span', { class: 'soft' }, o.label),
    h('div', { class: 'stepper' }, button('−', o.less, -1), input, button('+', o.more, 1)));
  return { el, input };
}

const shown = (n: number | undefined) => (n === undefined ? '' : String(n));

export interface SetForm {
  el: HTMLFormElement;
  /** Whether the person has changed anything in it. */
  touched(): boolean;
  setSubmit(text: string): void;
}

/**
 * The boxes for one set. `save` stores it: if that fails, what was typed stays put, with a button to try again.
 */
export function setForm(o: {
  type: SetType; kind: Kind; from: Partial<SetEntry>; submit: string; save(set: SetAmounts): Promise<void>;
}): SetForm {
  let submit = o.submit;
  let touched = false;
  const fields: HTMLElement[] = [];
  const text = { weight: () => '', reps: () => '', seconds: () => '' };

  if (o.type === 'weight' || o.kind === 'strength') {
    const added = o.type !== 'weight';
    const f = stepper({
      label: added ? 'Added kg' : 'Weight (kg)', name: added ? 'Added weight in kg' : 'Weight in kg', value: shown(o.from.weightKg),
      step: 0.5, min: 0, less: 'Less weight', more: 'More weight', placeholder: added ? 'None' : '',
    });
    text.weight = () => f.input.value;
    fields.push(f.el);
  }
  if (o.type !== 'time') {
    const f = stepper({ label: 'Reps', name: 'Reps', value: shown(o.from.reps), step: 1, min: 1, less: 'Fewer reps', more: 'More reps' });
    text.reps = () => f.input.value;
    if (o.type === 'reps') fields.unshift(f.el); else fields.push(f.el);
  } else if (o.kind === 'cardio') {
    const total = o.from.seconds;
    const min = stepper({ label: 'Minutes', name: 'Minutes', value: shown(total && Math.floor(total / 60)), step: 1, min: 0, less: 'Fewer minutes', more: 'More minutes' });
    const sec = stepper({ label: 'Seconds', name: 'Seconds', value: shown(total && total % 60), step: 5, min: 0, less: 'Fewer seconds', more: 'More seconds' });
    text.seconds = () => {
      const [m, s] = [min, sec].map((f) => (f.input.value.trim() ? parseNumber(f.input.value) : 0));
      return m === null || s === null ? '' : String(m * 60 + s);
    };
    fields.push(min.el, sec.el);
  } else {
    const f = stepper({ label: 'Seconds', name: 'Seconds', value: shown(o.from.seconds), step: 5, min: 1, less: 'Fewer seconds', more: 'More seconds' });
    text.seconds = () => f.input.value;
    fields.unshift(f.el);
  }

  const button = h('button', { type: 'submit', class: 'primary' }, submit);
  const message = h('p', { class: 'message', role: 'alert' });
  const form = h('form', {
    class: 'set-form', noValidate: true,
    async onsubmit(event) {
      event.preventDefault();
      if (button.disabled) return;
      const checked = checkSet(o.type, { weight: text.weight(), reps: text.reps(), seconds: text.seconds() });
      message.textContent = checked.ok ? '' : checked.message;
      if (!checked.ok) return;
      button.disabled = true;
      try {
        await o.save(checked.set);
        button.textContent = submit;
      } catch (error) {
        console.error(error);
        message.textContent = 'Not saved. Your phone may be out of space.';
        button.textContent = 'Try again';
      } finally {
        button.disabled = false;
      }
    },
  }, h('div', { class: 'fields' }, ...fields), message, button);
  form.addEventListener('input', () => { touched = true; });
  return { el: form, touched: () => touched, setSubmit(text) { submit = text; button.textContent = text; } };
}
