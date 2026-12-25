// @vitest-environment jsdom
import { expect, test } from 'vitest';
import { createFlat, flatLights } from '../../src/body/flat';
import type { Lights } from '../../src/domain/lighting';

const lit = (v: ReturnType<typeof createFlat>, sel: string) => v.el.querySelectorAll<SVGPathElement>(sel);

test('rhomboids light the middle trapezius on Flat', () =>
  expect(flatLights(new Map([['rhomboids', { part: 'main', level: 1 }]])).get('middle-trapezius')).toEqual({ part: 'main', level: 1 }));

test('a deep muscle that only helped does not dim the main muscle above it', () => {
  const l: Lights = new Map([['middle-trapezius', { part: 'main', level: 0.2 }], ['rhomboids', { part: 'help', level: 0.6 }]]);
  expect(flatLights(l).get('middle-trapezius')).toEqual({ part: 'main', level: 0.2 });
});

test('paint marks both sides of the body, and unlights them again', () => {
  const v = createFlat();
  v.paint(new Map([['mid-chest', { part: 'main', level: 1 }]]), 'trained');
  expect(lit(v, '[data-region="mid-chest"][data-part="main"]')).toHaveLength(2);
  v.paint(new Map(), 'trained');
  expect(lit(v, '[data-part="main"]')).toHaveLength(0);
});

test('selecting turns one muscle green, and clearing brings its colour back', () => {
  const v = createFlat();
  v.paint(new Map([['mid-chest', { part: 'main', level: 1 }]]), 'trained');
  const chest = lit(v, '[data-region="mid-chest"]')[0];
  const red = chest.style.fill;
  v.select('mid-chest');
  expect(lit(v, '[data-selected]')).toHaveLength(2);
  expect(chest.style.fill).not.toBe(red);
  v.paint(new Map([['mid-chest', { part: 'main', level: 1 }]]), 'trained'); // a repaint keeps the selection
  expect(chest.style.fill).not.toBe(red);
  v.select(null);
  expect(lit(v, '[data-selected]')).toHaveLength(0);
  expect(chest.style.fill).toBe(red);
});
