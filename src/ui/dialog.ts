import { h } from './dom';

/** Asks before doing something that can't be undone. Resolves to true only if the person confirms. */
export function ask({ title, body, confirm }: { title: string; body: string; confirm: string }): Promise<boolean> {
  return new Promise((resolve) => {
    const dialog: HTMLDialogElement = h('dialog', { class: 'dialog', 'aria-label': title },
      h('h2', {}, title),
      h('p', {}, body),
      h('div', { class: 'dialog-buttons' },
        h('button', { type: 'button', class: 'quiet', onclick: () => dialog.close() }, 'Cancel'),
        h('button', { type: 'button', class: 'primary', onclick: () => dialog.close('yes') }, confirm)));
    dialog.addEventListener('close', () => {
      dialog.remove();
      resolve(dialog.returnValue === 'yes');
    });
    document.body.append(dialog);
    dialog.showModal();
  });
}
