import { createFlat } from '../body/flat';
import { attachGestures } from '../body/gestures';
import type { GlassView, Side } from '../body/glass';
import { type BodyView, WHOLE_BODY, type Zoom } from '../body/view';
import type { Settings } from '../data/store';
import type { Lights, Mode } from '../domain/lighting';
import type { Region } from '../domain/muscles';
import { h } from './dom';

export interface BodyPane {
  el: HTMLElement;
  setLook(look: Settings['look']): void;
  paint(l: Lights, m: Mode): void;
  select(r: Region | null): void;
  /** Turns the Glass body to its front or back. */
  face(side: Side): void;
  destroy(): void;
}

const CANT_SHOW = "This phone can't show the 3D body, so you're seeing Flat.";
const NOT_LOADED = "The 3D body didn't load, so you're seeing Flat.";

/** There is one 3D body, shared by every pane, because each one costs a phone a lot of memory. */
let glass: Promise<GlassView> | null = null;
/** Set once 3D has failed in a way that won't change until the app is opened again. */
let broken = false;
let lostAt = 0;
const LOST_AGAIN_MS = 60_000;

/** The panes on screen. The last one, on top, has the 3D body. */
const panes: { takeGlass(): void }[] = [];

async function loadGlass(): Promise<GlassView> {
  glass ??= import('../body/glass').then((m) => m.createGlass());
  try {
    return await glass;
  } catch (error) {
    glass = null;
    throw error;
  }
}

/** The body with its gestures and buttons, in whichever look is chosen. */
export function createBodyPane(o: { onTap?(r: Region): void; onSwipe?(dir: 'older' | 'newer'): void } = {}): BodyPane {
  const flat = createFlat();
  /** The Glass body, while this pane has it. */
  let mine: GlassView | null = null;
  let look: Settings['look'] | null = null;
  let zoom: Zoom = WHOLE_BODY;
  let painted: [Lights, Mode] = [new Map(), 'trained'];
  let selected: Region | null = null;
  let facing: Side | null = null;

  const whole = h('button', { type: 'button', class: 'pill whole', hidden: true, onclick: () => setZoom(WHOLE_BODY) }, 'Whole body');
  const turn = h('button', { type: 'button', class: 'pill turn', hidden: true, onclick: () => mine?.showSide(mine.side() === 'front' ? 'back' : 'front') });
  const hint = h('p', { class: 'body-hint soft', hidden: true }, 'Drag to turn', h('br'), 'Pinch to zoom');
  const status = h('p', { class: 'body-status soft', role: 'status' });
  const el = h('div', { class: 'body-pane' }, flat.el, hint, whole, turn, status);

  const view = (): BodyView => mine ?? flat;

  function setZoom(z: Zoom) {
    zoom = z;
    whole.hidden = z.scale === 1;
    hint.hidden = !mine || z.scale !== 1;
    view().setZoom(z);
  }

  /** Brings whichever body is on show up to date. */
  function refresh() {
    flat.el.hidden = mine !== null;
    turn.hidden = mine === null;
    if (mine) turn.textContent = mine.side() === 'front' ? 'See the back' : 'See the front';
    view().paint(...painted);
    view().select(selected);
    setZoom(zoom);
  }

  function useFlat(message = '') {
    mine = null;
    status.textContent = message;
    refresh();
  }

  async function useGlass() {
    if (broken) return useFlat(CANT_SHOW);
    if (!mine) status.textContent = 'Loading the 3D body…';
    try {
      const loaded = await loadGlass();
      if (look !== 'glass' || panes.at(-1) !== pane) return;
      mine = loaded;
      mine.on.turned = refresh;
      mine.on.lost = () => {
        loaded.destroy();
        glass = null;
        mine = null;
        // Losing it once can be bad luck, so start again. Twice in a row means this phone can't keep it.
        broken = Date.now() - lostAt < LOST_AGAIN_MS;
        lostAt = Date.now();
        refresh();
        void useGlass();
      };
      el.prepend(mine.el);
      if (facing) mine.showSide(facing);
      mine.resize();
      status.textContent = '';
      refresh();
    } catch (error) {
      console.warn(error);
      const { NotLoaded } = await import('../body/glass').catch(() => ({ NotLoaded: null }));
      broken = NotLoaded !== null && !(error instanceof NotLoaded);
      if (look === 'glass') useFlat(broken ? CANT_SHOW : NOT_LOADED);
    }
  }

  const detach = attachGestures(el, {
    getZoom: () => zoom,
    setZoom,
    dragTurns: () => mine !== null,
    onTurn: (dx) => mine?.turn(dx),
    onSwipe: (dir) => o.onSwipe?.(dir),
    onTap(p) {
      const r = o.onTap && view().regionAt(p);
      if (r) o.onTap!(r);
    },
  });

  const pane = { takeGlass() { if (look === 'glass') void useGlass(); } };
  panes.push(pane);
  refresh();

  return {
    el,
    setLook(next) {
      if (next === look) return;
      look = next;
      zoom = WHOLE_BODY;
      if (look === 'glass') { refresh(); void useGlass(); } else {
        mine?.el.remove();
        useFlat();
      }
    },
    paint(l, m) { painted = [l, m]; view().paint(l, m); },
    select(r) { selected = r; view().select(r); },
    face(side) { facing = side; mine?.showSide(side); },
    destroy() {
      detach();
      panes.splice(panes.indexOf(pane), 1);
      flat.destroy();
      el.remove();
      panes.at(-1)?.takeGlass();
    },
  };
}
