import { createFlat } from '../body/flat';
import { attachGestures } from '../body/gestures';
import { type BodyView, type Pt, WHOLE_BODY, type Zoom } from '../body/view';
import type { Settings } from '../data/store';
import type { Lights, Mode } from '../domain/lighting';
import type { Region } from '../domain/muscles';
import { h } from './dom';

export interface BodyPane {
  el: HTMLElement;
  setLook(look: Settings['look']): void;
  paint(l: Lights, m: Mode): void;
  select(r: Region | null): void;
  destroy(): void;
}

/** The body with its gestures and buttons, in whichever look is chosen. */
export function createBodyPane(o: { onTap?(r: Region): void; onSwipe?(dir: 'older' | 'newer'): void } = {}): BodyPane {
  const whole = h('button', { type: 'button', class: 'pill whole', hidden: true, onclick: () => setZoom(WHOLE_BODY) }, 'Whole body');
  const el = h('div', { class: 'body-pane' }, whole);
  let zoom: Zoom = WHOLE_BODY;
  const view: BodyView = createFlat();
  el.prepend(view.el);
  let look: Settings['look'] | null = null;

  const setZoom = (z: Zoom) => {
    zoom = z;
    whole.hidden = z.scale === 1;
    view.setZoom(z);
  };
  const detach = attachGestures(el, {
    getZoom: () => zoom,
    setZoom,
    dragTurns: () => false,
    onTurn: () => {},
    onSwipe: (dir) => o.onSwipe?.(dir),
    onTap(p: Pt) {
      const r = o.onTap && view.regionAt(p);
      if (r) o.onTap!(r);
    },
  });

  return {
    el,
    setLook(next) {
      if (next === look) return;
      look = next;
      setZoom(WHOLE_BODY);
    },
    paint: (l, m) => view.paint(l, m),
    select: (r) => view.select(r),
    destroy() { detach(); view.destroy(); el.remove(); },
  };
}
