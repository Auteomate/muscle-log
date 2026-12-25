type Child = Node | string | null | false | undefined;
type Props<T> = { [K in keyof T]?: T[K] | null } & { class?: string; [attribute: `aria-${string}` | `data-${string}`]: string | null };

/**
 * Makes an element. Properties are set as properties, and `aria-` and `data-` names as attributes.
 * Text always goes in as text, so nothing a person typed is ever read as markup.
 */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K, props: Props<HTMLElementTagNameMap[K]> = {}, ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === null || v === undefined) continue;
    if (k === 'class') el.className = v as string;
    else if (k.startsWith('aria-') || k.startsWith('data-')) el.setAttribute(k, v as string);
    else (el as unknown as Record<string, unknown>)[k] = v;
  }
  el.append(...children.filter((c): c is Node | string => c !== null && c !== undefined && c !== false));
  return el;
}

const ICONS = { left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7' };

export function icon(name: keyof typeof ICONS): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', ICONS[name]);
  svg.append(path);
  return svg;
}

/** A row of buttons of which one is on. Returns the row and a function that changes which. */
export function choice<T extends string>(
  label: string, className: string, options: readonly (readonly [T, string])[], pick: (value: T) => void,
): { el: HTMLElement; set(value: T): void } {
  const buttons = options.map(([value, text]) => h('button', { type: 'button', 'data-value': value, onclick: () => pick(value) }, text));
  const el = h('div', { class: className, 'aria-label': label }, ...buttons);
  el.setAttribute('role', 'group');
  return {
    el,
    set(value) { for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.value === value)); },
  };
}
