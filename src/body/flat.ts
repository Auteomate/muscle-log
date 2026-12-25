import flatBody from '../data-gen/flat-body.json';
import { type Lights, mergeLight } from '../domain/lighting';
import { FLAT_FALLBACK, type Region } from '../domain/muscles';
import { type BodyView, COLOURS, SELECTED, UNLIT } from './view';

/** How far, in px, a tap may miss a muscle. */
const NEAR = 8;
const SVG = 'http://www.w3.org/2000/svg';

/** Moves the light of muscles Flat can't show to the nearest one it can. */
export function flatLights(l: Lights): Lights {
  const out: Lights = new Map();
  for (const [r, light] of l) mergeLight(out, FLAT_FALLBACK[r] ?? r, light);
  return out;
}

function mix(from: string, to: string, t: number): string {
  const channel = (i: number) => {
    const [a, b] = [from, to].map((c) => parseInt(c.slice(i, i + 2), 16));
    return Math.round(a + (b - a) * t);
  };
  return `rgb(${channel(1)}, ${channel(3)}, ${channel(5)})`;
}

function svgEl<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string>): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
}

function drawSide(side: typeof flatBody.front, label: string): HTMLElement {
  const svg = svgEl('svg', { viewBox: `0 0 ${side.width} ${side.height}`, role: 'img', 'aria-label': `${label} of the body` });
  svg.append(svgEl('path', { d: side.outline, class: 'outline' }));
  // The artwork covers one half of the body; the other half is its mirror image.
  for (const transform of ['', `matrix(-1 0 0 1 ${side.width} 0)`]) {
    const half = svgEl('g', transform ? { transform } : {});
    for (const r of side.regions) half.append(svgEl('path', { d: r.d, 'data-region': r.id, 'data-part': '' }));
    svg.append(half);
  }
  const figure = document.createElement('figure');
  const caption = document.createElement('figcaption');
  caption.textContent = label;
  figure.append(svg, caption);
  return figure;
}

/** Front and back side by side. */
export function createFlat(): BodyView {
  const el = document.createElement('div');
  el.className = 'flat';
  const picture = document.createElement('div');
  picture.className = 'flat-picture';
  picture.append(drawSide(flatBody.front, 'Front'), drawSide(flatBody.back, 'Back'));
  el.append(picture);

  const shapes = [...picture.querySelectorAll<SVGPathElement>('[data-region]')];
  const colours = new Map<Region, string>();
  let selected: Region | null = null;

  const colour = () => {
    for (const s of shapes) {
      const r = s.dataset.region!;
      s.toggleAttribute('data-selected', r === selected);
      s.style.fill = r === selected ? SELECTED : colours.get(r) ?? UNLIT;
    }
  };
  colour();

  return {
    el,
    paint(l, mode) {
      const lights = flatLights(l);
      colours.clear();
      for (const [r, light] of lights) colours.set(r, mix(...COLOURS[mode][light.part], light.level));
      for (const s of shapes) s.dataset.part = lights.get(s.dataset.region!)?.part ?? '';
      colour();
    },
    setZoom({ scale, x, y }) { picture.style.transform = `translate(${x}px, ${y}px) scale(${scale})`; },
    resize() {},
    destroy() { el.remove(); },
    regionAt(p) {
      const b = el.getBoundingClientRect();
      const [cx, cy] = [b.left + b.width / 2 + p.x, b.top + b.height / 2 + p.y];
      const at = (x: number, y: number) =>
        document.elementsFromPoint(x, y).map((n) => (picture.contains(n) ? n.getAttribute('data-region') : null)).find(Boolean);
      for (const [dx, dy] of [[0, 0], [0, -NEAR], [0, NEAR], [-NEAR, 0], [NEAR, 0]]) {
        const r = at(cx + dx, cy + dy);
        if (r) return r;
      }
      return null;
    },
    select(r) {
      selected = r && (FLAT_FALLBACK[r] ?? r);
      colour();
    },
  };
}
