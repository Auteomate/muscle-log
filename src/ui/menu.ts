import { makeBackup, parseBackup } from '../domain/backup';
import { dayOf, plainDate } from '../domain/dates';
import { FADES, type FadeDays } from '../domain/lighting';
import type { App } from './app';
import { ask } from './dialog';
import { choice, h } from './dom';

/** Far more than a lifetime of workouts. Reading a long video into memory could crash the app. */
const MAX_BYTES = 50_000_000;
const LICENCE = 'https://creativecommons.org/licenses/by-sa/4.0/';
const workouts = (n: number) => `${n} workout${n === 1 ? '' : 's'}`;

/** Backup and About. */
export function openMenu(app: App, root: HTMLElement): void {
  const last = h('p', { class: 'soft' });
  const status = h('p', { class: 'menu-status', role: 'status' });
  // Asking only for .json files hides real backups on Android: one that came through WhatsApp, say, is labelled as
  // another type. So every file can be chosen, and parseBackup turns away the wrong ones.
  const picker = h('input', { type: 'file', hidden: true, onchange: () => void upload() });

  const showLast = () => {
    const at = app.data.settings.lastBackupAt;
    last.textContent = at === null ? 'Never downloaded' : `Last downloaded ${plainDate(dayOf(at))}`;
  };

  const fadeMessage = h('p', { class: 'message', role: 'status' });
  const fades = choice('Colours fade over', 'modes', FADES.map((d) => [String(d), `${d} days`] as const), async (d) => {
    fadeMessage.textContent = '';
    try {
      await app.saveSettings({ fadeDays: Number(d) as FadeDays });
      fades.set(d);
    } catch (error) {
      console.error(error);
      fadeMessage.textContent = 'Not saved. Your phone may be out of space.';
    }
  });
  fades.set(String(app.data.settings.fadeDays));

  async function download() {
    const now = Date.now();
    const { filename, text } = makeBackup(app.data, now);
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    h('a', { href: url, download: filename }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    status.textContent = '';
    await app.saveSettings({ lastBackupAt: now }).catch(console.error);
    showLast();
  }

  /** Whether to go ahead: only asks when there is something on the phone to lose. */
  function sure(count: number, from: string | null, to: string | null): Promise<boolean> {
    const { data } = app;
    if (!data.workouts.length && !data.custom.length && !data.corrections.length) return Promise.resolve(true);
    const range = !from || !to ? '' : from === to ? `, on ${plainDate(from, true)}` : `, from ${plainDate(from, true)} to ${plainDate(to, true)}`;
    const lose = data.workouts.length ? `the ${workouts(data.workouts.length)}` : 'the exercises you added or corrected';
    return ask({
      title: 'Replace your workouts?',
      body: `This backup has ${count ? workouts(count) : 'no workouts'}${range}. It will replace ${lose} on this phone.`,
      confirm: 'Replace',
    });
  }

  async function upload() {
    const file = picker.files?.[0];
    if (!file) return;
    status.textContent = '';
    try {
      if (file.size > MAX_BYTES) { status.textContent = "This isn't a Muscle log backup."; return; }
      const parsed = parseBackup(await file.text());
      if (!parsed.ok) { status.textContent = parsed.message; return; }
      const { summary, snapshot } = parsed;
      if (!await sure(summary.workouts, summary.from, summary.to)) return;
      await app.replaceAll(snapshot);
      status.textContent = `Restored ${workouts(summary.workouts)}.`;
    } catch (error) {
      console.error(error);
      status.textContent = "The backup wasn't restored, and nothing on this phone has changed. Your phone may be out of space.";
    } finally {
      picker.value = ''; // so the same file can be chosen again
    }
  }

  const el = h('section', { class: 'layer menu', 'aria-label': 'Menu' },
    h('header', { class: 'layer-top' }, h('h2', {}, 'Menu'),
      h('button', { type: 'button', class: 'quiet', onclick: () => close() }, 'Close')),
    h('div', { class: 'scroll' },
      h('h3', { class: 'panel-heading' }, 'Colours fade over'),
      fades.el, fadeMessage,
      h('p', { class: 'soft' }, 'The list of muscles you haven’t worked covers the same days.'),
      h('h3', { class: 'panel-heading' }, 'Backup'),
      h('p', {}, 'Your workouts are only on this phone. Download a backup now and then, and keep it somewhere else.'),
      h('div', { class: 'menu-buttons' },
        h('button', { type: 'button', class: 'primary', onclick: () => void download() }, 'Download backup'),
        h('button', { type: 'button', class: 'quiet', onclick: () => picker.click() }, 'Upload backup')),
      picker, last, status,
      h('h3', { class: 'panel-heading' }, 'About'),
      h('p', {}, 'The muscles each exercise works were graded with the help of AI. They are general guidance, and you can correct them while logging an exercise.'),
      h('p', { class: 'soft' }, 'Muscle map: Humanome (humanome.co), from Z-Anatomy and BodyParts3D, CC BY-SA 4.0'),
      h('p', { class: 'soft' }, '3D body: "Z-Anatomy — The libre 3D atlas of anatomy", CC BY-SA 4.0, based on "BodyParts3D, © The Database Center for Life Science". Adapted for Svitylo 3D Anatomy Atlas, then simplified for this app.'),
      h('p', { class: 'soft' }, 'Licence for the artwork: ', h('a', { href: LICENCE, target: '_blank', rel: 'noopener' }, 'CC BY-SA 4.0')),
      h('p', { class: 'soft' }, h('a', { href: `${import.meta.env.BASE_URL}licences.txt`, target: '_blank', rel: 'noopener' }, 'Licences'), ' for the code, font and exercise list')));

  showLast();
  root.append(el);
  const close = app.pushLayer(() => el.remove());
}
