// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { attachGestures, clampZoom, pinch } from '../../src/body/gestures';
import type { Zoom } from '../../src/body/view';

const SIZE = { w: 400, h: 400 };
let el: HTMLElement;
let zoom: Zoom;
let turns: boolean;
let calls: { tap: unknown[]; turn: number[]; swipe: string[] };
let detach: () => void;

beforeEach(() => {
  vi.useFakeTimers();
  el = document.body.appendChild(document.createElement('div'));
  // jsdom has no layout: a 400 x 400 body whose centre is at (200, 200).
  el.getBoundingClientRect = () => ({ left: 0, top: 0, width: SIZE.w, height: SIZE.h }) as DOMRect;
  zoom = { scale: 1, x: 0, y: 0 };
  turns = false;
  calls = { tap: [], turn: [], swipe: [] };
  detach = attachGestures(el, {
    getZoom: () => zoom, setZoom: (z) => { zoom = z; }, dragTurns: () => turns,
    onTap: (p) => calls.tap.push(p), onTurn: (dx) => calls.turn.push(dx), onSwipe: (d) => calls.swipe.push(d),
  });
});
afterEach(() => { detach(); el.remove(); vi.useRealTimers(); });

const fire = (type: string, x: number, y: number, pointerId = 1) =>
  el.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, pointerId, bubbles: true }));
const tap = (x: number, y: number) => { fire('pointerdown', x, y); fire('pointerup', x, y); };
const drag = (x: number, y: number, toX: number, toY: number) => {
  fire('pointerdown', x, y);
  fire('pointermove', (x + toX) / 2, (y + toY) / 2);
  fire('pointermove', toX, toY);
  fire('pointerup', toX, toY);
};

test('pinch keeps the point under the fingers still', () => {
  const z = pinch({ scale: 1, x: 0, y: 0 }, [{ x: 40, y: -100 }, { x: 60, y: -100 }], [{ x: 30, y: -100 }, { x: 70, y: -100 }], { w: 393, h: 460 });
  expect(z.scale).toBe(2);
  expect(50 * z.scale + z.x).toBeCloseTo(50);
  expect(-100 * z.scale + z.y).toBeCloseTo(-100);
});

test('zoom stays between 1 and 5 and the body stays in view', () => {
  expect(clampZoom({ scale: 9, x: 9999, y: 0 }, SIZE)).toEqual({ scale: 5, x: 800, y: 0 });
  expect(clampZoom({ scale: 0.2, x: -50, y: 50 }, SIZE)).toEqual({ scale: 1, x: 0, y: 0 });
});

test('one tap calls onTap once, measured from the centre', () => {
  tap(150, 260);
  expect(calls.tap).toEqual([]); // it might still become a double tap
  vi.advanceTimersByTime(320);
  expect(calls.tap).toEqual([{ x: -50, y: 60 }]);
  vi.advanceTimersByTime(5000);
  expect(calls.tap).toHaveLength(1);
});

test('a double tap zooms and never calls onTap', () => {
  tap(250, 200);
  vi.advanceTimersByTime(150);
  tap(250, 200);
  vi.advanceTimersByTime(1000);
  expect(zoom).toEqual({ scale: 2.5, x: -75, y: 0 }); // the tapped point stays where it is
  expect(calls.tap).toEqual([]);
  tap(250, 200);
  vi.advanceTimersByTime(150);
  tap(250, 200);
  expect(zoom).toEqual({ scale: 1, x: 0, y: 0 });
});

test('a drag or a pinch never calls onTap', () => {
  drag(200, 200, 200, 240);
  fire('pointerdown', 180, 200, 1);
  fire('pointerdown', 220, 200, 2);
  fire('pointermove', 260, 200, 2);
  fire('pointerup', 260, 200, 2);
  fire('pointerup', 180, 200, 1);
  vi.advanceTimersByTime(1000);
  expect(zoom.scale).toBe(2);
  expect(calls.tap).toEqual([]);
  expect(calls.swipe).toEqual([]);
});

test('a sideways swipe changes session only on Flat at normal size', () => {
  drag(100, 200, 200, 210);
  drag(200, 200, 100, 210);
  drag(100, 200, 130, 200); // too short
  drag(100, 200, 160, 300); // mostly downwards
  expect(calls.swipe).toEqual(['older', 'newer']);
  zoom = { scale: 2, x: 0, y: 0 };
  drag(100, 200, 200, 210);
  expect(calls.swipe).toHaveLength(2);
  expect(zoom).toEqual({ scale: 2, x: 100, y: 10 }); // it moved the picture instead
});

test('on Glass a drag turns the body, and moves it up and down when zoomed in', () => {
  turns = true;
  zoom = { scale: 2, x: 0, y: 0 };
  drag(100, 200, 200, 250);
  expect(calls.turn.reduce((a, b) => a + b, 0)).toBe(50); // 100 px at twice the size
  expect(zoom).toEqual({ scale: 2, x: 0, y: 50 });
  expect(calls.swipe).toEqual([]);
});

test('a cancelled touch does nothing', () => {
  fire('pointerdown', 200, 200);
  fire('pointercancel', 200, 200);
  vi.advanceTimersByTime(1000);
  expect(calls).toEqual({ tap: [], turn: [], swipe: [] });
});
