import type { Pt, Size, Zoom } from './view';
import { WHOLE_BODY } from './view';

const MAX_SCALE = 5;
const DOUBLE_TAP_SCALE = 2.5;
const DOUBLE_TAP_MS = 320;
const TAP_PX = 10;
const SWIPE_PX = 45;

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** Keeps the scale in range and the body in view. */
export function clampZoom(z: Zoom, { w, h }: Size): Zoom {
  const scale = clamp(z.scale, 1, MAX_SCALE);
  const mx = (w / 2) * (scale - 1);
  const my = (h / 2) * (scale - 1);
  return { scale, x: clamp(z.x, -mx, mx) || 0, y: clamp(z.y, -my, my) || 0 };
}

/** Rescales so that whatever was at `from` ends up at `to`. */
function zoomAbout(start: Zoom, scale: number, from: Pt, to: Pt, size: Size): Zoom {
  const s = clamp(scale, 1, MAX_SCALE);
  const along = (f: number, t: number, offset: number) => t - ((f - offset) / start.scale) * s;
  return clampZoom({ scale: s, x: along(from.x, to.x, start.x), y: along(from.y, to.y, start.y) }, size);
}

const middle = ([a, b]: [Pt, Pt]): Pt => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const apart = ([a, b]: [Pt, Pt]) => Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));

/** Two fingers moving: the point between them stays between them. */
export function pinch(start: Zoom, from: [Pt, Pt], to: [Pt, Pt], size: Size): Zoom {
  return zoomAbout(start, (start.scale * apart(to)) / apart(from), middle(from), middle(to), size);
}

const swipeOf = (dx: number, dy: number): 'older' | 'newer' | null =>
  Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'older' : 'newer') : null;

export interface GestureHandlers {
  getZoom(): Zoom;
  setZoom(z: Zoom): void;
  /** True when dragging sideways turns the body instead of moving the picture. */
  dragTurns(): boolean;
  onTap(p: Pt): void;
  onTurn(dx: number): void;
  onSwipe(dir: 'older' | 'newer'): void;
}

/** Tap, double tap, drag, swipe and pinch on the body. Returns a function that stops listening. */
export function attachGestures(el: HTMLElement, h: GestureHandlers): () => void {
  const fingers = new Map<number, Pt>();
  /** Where a one-finger touch began. Null once a second finger has joined in. */
  let touch: { at: Pt; scale: number; moved: boolean } | null = null;
  let pinching: { zoom: Zoom; from: [Pt, Pt] } | null = null;
  let waiting: { at: Pt; timer: ReturnType<typeof setTimeout> } | null = null;

  const box = () => el.getBoundingClientRect();
  const size = (): Size => ({ w: box().width, h: box().height });
  const point = (e: PointerEvent): Pt => {
    const b = box();
    return { x: e.clientX - b.left - b.width / 2, y: e.clientY - b.top - b.height / 2 };
  };
  const stopWaiting = () => { if (waiting) clearTimeout(waiting.timer); waiting = null; };

  const tapped = (at: Pt) => {
    if (waiting) {
      stopWaiting();
      const z = h.getZoom();
      h.setZoom(z.scale > 1 ? WHOLE_BODY : zoomAbout(z, DOUBLE_TAP_SCALE, at, at, size()));
      return;
    }
    waiting = { at, timer: setTimeout(() => { waiting = null; h.onTap(at); }, DOUBLE_TAP_MS) };
  };

  const down = (e: PointerEvent) => {
    if ((e.target as Element).closest('button')) return;
    try { el.setPointerCapture(e.pointerId); } catch { /* the finger has already lifted */ }
    const at = point(e);
    fingers.set(e.pointerId, at);
    if (fingers.size === 1) touch = { at, scale: h.getZoom().scale, moved: false };
    else {
      touch = null;
      stopWaiting();
      pinching = fingers.size === 2 ? { zoom: h.getZoom(), from: [...fingers.values()] as [Pt, Pt] } : null;
    }
  };

  const move = (e: PointerEvent) => {
    const before = fingers.get(e.pointerId);
    if (!before) return;
    const at = point(e);
    fingers.set(e.pointerId, at);
    if (pinching) {
      h.setZoom(pinch(pinching.zoom, pinching.from, [...fingers.values()] as [Pt, Pt], size()));
      return;
    }
    if (fingers.size !== 1) return;
    let from = before;
    if (touch && !touch.moved) {
      if (Math.hypot(at.x - touch.at.x, at.y - touch.at.y) < TAP_PX) return;
      touch.moved = true;
      stopWaiting();
      from = touch.at;
    }
    const [dx, dy] = [at.x - from.x, at.y - from.y];
    const z = h.getZoom();
    const turning = h.dragTurns();
    if (turning) h.onTurn(dx / z.scale);
    if (z.scale > 1) h.setZoom(clampZoom({ ...z, x: z.x + (turning ? 0 : dx), y: z.y + dy }, size()));
  };

  const up = (e: PointerEvent) => {
    if (!fingers.delete(e.pointerId)) return;
    pinching = null;
    if (fingers.size || !touch) return;
    const { at, scale, moved } = touch;
    touch = null;
    if (e.type === 'pointercancel') return;
    if (!moved) return tapped(at);
    const end = point(e);
    const dir = swipeOf(end.x - at.x, end.y - at.y);
    if (dir && scale === 1 && !h.dragTurns()) h.onSwipe(dir);
  };

  el.addEventListener('pointerdown', down);
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  return () => {
    stopWaiting();
    el.removeEventListener('pointerdown', down);
    el.removeEventListener('pointermove', move);
    el.removeEventListener('pointerup', up);
    el.removeEventListener('pointercancel', up);
  };
}

/** Sideways swipes on something that otherwise scrolls up and down. */
export function attachSwipe(el: HTMLElement, onSwipe: (dir: 'older' | 'newer') => void): void {
  let from: Pt | null = null;
  el.addEventListener('pointerdown', (e) => { from = { x: e.clientX, y: e.clientY }; });
  el.addEventListener('pointercancel', () => { from = null; });
  el.addEventListener('pointerup', (e) => {
    const dir = from && swipeOf(e.clientX - from.x, e.clientY - from.y);
    from = null;
    if (dir) onSwipe(dir);
  });
}
