import {
  BufferAttribute, BufferGeometry, Color, DoubleSide, Group, LinearSRGBColorSpace, Mesh, PerspectiveCamera, Raycaster,
  Scene, ShaderMaterial, Vector2, WebGLRenderer,
} from 'three';
import { type Lights, type Mode, shownStrength } from '../domain/lighting';
import type { Region } from '../domain/muscles';
import { type BodyView, COLOURS, SELECTED, WHOLE_BODY, type Zoom } from './view';

export type Side = 'front' | 'back';

export interface GlassView extends BodyView {
  turn(dx: number): void;
  showSide(s: Side): void;
  side(): Side;
  /** Told when the body has turned to its other side, and when its 3D picture was lost and didn't come back. */
  on: { turned(): void; lost(): void };
}

/** The files with the 3D body couldn't be fetched, which may work another time. */
export class NotLoaded extends Error {}

interface Header { origin: number[]; step: number; parts: { name: string; vertices: number; indices: number }[] }

const VERTEX = `
varying vec3 vNormal, vPosition;
void main() {
  vec4 p = modelViewMatrix * vec4(position, 1.);
  vPosition = p.xyz;
  vNormal = normalMatrix * normal;
  gl_Position = projectionMatrix * p;
}`;

// Unlit parts are clear in the middle and stronger at the edges, like glass. Lit ones turn solid as they get brighter.
const FRAGMENT = `
precision highp float;
varying vec3 vNormal, vPosition;
uniform vec3 edge, fill, faint, strong;
uniform float inner, outer, power, level;
void main() {
  vec3 n = normalize(vNormal), v = normalize(-vPosition);
  float facing = abs(dot(n, v)), rim = pow(1. - facing, power);
  vec4 clear = vec4(mix(fill, edge, rim), mix(inner, outer, rim));
  float light = .5 + .5 * max(0., dot(n * sign(dot(n, v)), normalize(vec3(-.35, .6, .75))));
  vec3 lit = mix(faint, strong, level) * light + pow(1. - facing, 3.) * .18;
  gl_FragColor = mix(clear, vec4(lit, mix(.18, 1., smoothstep(.1, .75, level))), smoothstep(0., .18, level));
}`;

/** Edge colour, fill colour, how solid the middle and the edge are, and how narrow the edge is. */
type Clear = [edge: string, fill: string, inner: number, outer: number, power: number];
const BONES: Clear = ['#ffffff', '#f4fafa', 0.1, 0.62, 1.4];
const MUSCLE: Clear = ['#4d8790', '#8fb7bc', 0.03, 0.36, 2.2];
const SKIN: Clear = ['#1f5b66', '#cfe6e8', 0.05, 0.85, 2.6];
const SELECTED_FAINT = '#7fd8a0';

const START_ANGLE = -0.45;
const RADIANS_PER_PX = 0.011;
const TURN = Math.PI * 2;
/** The space the body needs, in metres, and the height of its middle. */
const FRAME = { height: 1.86, width: 0.8, middle: 0.855 };
const FIELD_OF_VIEW = 20;
/** How far, in px, a tap may miss a muscle, and how much nearer, in metres, a neighbour must be to win. */
const NEAR = 10;
const FAR_SIDE = 0.05;
/** How long to wait for a lost 3D picture to come back. */
const LOST_MS = 3000;

// The shader writes colours to the screen as they are, so they must not be converted on the way in.
const raw = (colour: string) => new Color().setStyle(colour, LinearSRGBColorSpace);

async function load(name: string): Promise<Response> {
  const response = await fetch(`${import.meta.env.BASE_URL}${name}`).catch(() => null);
  if (!response?.ok) throw new NotLoaded(name);
  return response;
}

interface Part { mesh: Mesh<BufferGeometry, ShaderMaterial>; region: Region | null; now: number; goal: number }

function buildParts(header: Header, bin: ArrayBuffer): Part[] {
  let at = 0;
  const read = (count: number) => {
    const values = new Uint16Array(bin, at, count);
    at += count * 2;
    return values;
  };
  return header.parts.map(({ name, vertices, indices }) => {
    const packed = read(vertices * 3);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(Float32Array.from(packed, (n, i) => header.origin[i % 3] + n * header.step), 3));
    geometry.setIndex(new BufferAttribute(read(indices), 1));
    geometry.computeVertexNormals();
    const [edge, fill, inner, outer, power] = name === 'bones' ? BONES : name === 'skin' ? SKIN : MUSCLE;
    const material = new ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, side: DoubleSide,
      uniforms: {
        edge: { value: raw(edge) }, fill: { value: raw(fill) }, inner: { value: inner }, outer: { value: outer }, power: { value: power },
        faint: { value: new Color() }, strong: { value: new Color() }, level: { value: 0 },
      },
    });
    const mesh = new Mesh(geometry, material);
    mesh.renderOrder = name === 'bones' ? 2 : name === 'skin' ? 9 : 3;
    return { mesh, region: name === 'bones' || name === 'skin' ? null : name, now: 0, goal: 0 };
  });
}

/** The see-through body that turns. Rejects if 3D can't start, or with NotLoaded if its files can't be fetched. */
export async function createGlass(): Promise<GlassView> {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  let parts: Part[];
  try {
    const [header, bin] = await Promise.all([
      load('body3d.json').then((r) => r.json() as Promise<Header>), load('body3d.bin').then((r) => r.arrayBuffer()),
    ]);
    parts = buildParts(header, bin);
  } catch (error) {
    renderer.dispose();
    throw error;
  }

  const el = document.createElement('div');
  el.className = 'glass';
  const canvas = renderer.domElement;
  canvas.setAttribute('role', 'img');
  el.append(canvas);

  const body = new Group();
  body.add(...parts.map((p) => p.mesh));
  const scene = new Scene();
  scene.add(body);
  const camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 0.1, 30);
  const muscles = parts.filter((p) => p.region);
  const still = matchMedia('(prefers-reduced-motion: reduce)');

  const on = { turned() {}, lost() {} };
  let zoom: Zoom = WHOLE_BODY;
  let lights: Lights = new Map();
  let mode: Mode = 'trained';
  let selected: Region | null = null;
  let angle = START_ANGLE;
  /** The angle being turned to, when a button asked for it. */
  let turningTo: number | null = null;
  let frame = 0;
  let lastSide: Side = 'front';

  const sideAt = (a: number): Side => (Math.cos(a) < 0 ? 'back' : 'front');
  const draw = () => { if (!frame) frame = requestAnimationFrame(render); };

  function render() {
    frame = 0;
    let moving = false;
    for (const p of muscles) {
      const gap = p.goal - p.now;
      if (Math.abs(gap) > 0.004 && !still.matches) { p.now += gap * 0.16; moving = true; } else p.now = p.goal;
      const lit = p.now > 0.05;
      p.mesh.material.uniforms.level.value = p.now;
      p.mesh.material.depthWrite = lit;
      p.mesh.renderOrder = lit ? 1 : 3;
    }
    if (turningTo !== null) {
      const gap = turningTo - angle;
      if (Math.abs(gap) < 0.004 || still.matches) { angle = turningTo; turningTo = null; } else { angle += gap * 0.14; moving = true; }
    }
    body.rotation.y = angle;
    if (sideAt(angle) !== lastSide) { lastSide = sideAt(angle); on.turned(); }
    canvas.setAttribute('aria-label', `The ${lastSide} of the body in 3D`);
    renderer.render(scene, camera);
    if (moving) draw();
  }

  function colour() {
    const tints = COLOURS[mode];
    for (const p of muscles) {
      const light = lights.get(p.region!);
      const isSelected = p.region === selected;
      if (light || isSelected) {
        const [faint, strong] = isSelected ? [SELECTED_FAINT, SELECTED] : tints[light!.part];
        p.mesh.material.uniforms.faint.value = raw(faint);
        p.mesh.material.uniforms.strong.value = raw(strong);
      }
      // With one muscle picked out, the rest step back.
      p.goal = isSelected ? 1 : light ? shownStrength(light) * (selected ? 0.3 : 1) : 0;
    }
    draw();
  }

  function resize() {
    const [w, h] = [el.clientWidth, el.clientHeight];
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const reach = Math.max(FRAME.height / 2, FRAME.width / 2 / camera.aspect) / Math.tan((FIELD_OF_VIEW / 2) * (Math.PI / 180));
    camera.position.set(0, FRAME.middle, reach + 0.15);
    camera.zoom = zoom.scale;
    camera.setViewOffset(w, h, -zoom.x, -zoom.y, w, h);
    draw();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(el);

  let lost = false;
  let lostTimer: ReturnType<typeof setTimeout> | undefined;
  // Phones often take 3D away from an app in the background and give it back on return, so that time doesn't count.
  const waitForReturn = () => {
    clearTimeout(lostTimer);
    if (lost && !document.hidden) lostTimer = setTimeout(() => on.lost(), LOST_MS);
  };
  document.addEventListener('visibilitychange', waitForReturn);
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault(); // asks for the picture back
    lost = true;
    waitForReturn();
  });
  canvas.addEventListener('webglcontextrestored', () => { lost = false; waitForReturn(); draw(); });

  const ray = new Raycaster();
  return {
    el, on, resize,
    paint(l, m) { lights = l; mode = m; colour(); },
    select(r) { selected = r; colour(); },
    setZoom(z) { zoom = z; resize(); },
    turn(dx) { angle += dx * RADIANS_PER_PX; turningTo = null; draw(); },
    side: () => sideAt(turningTo ?? angle),
    showSide(s) {
      // Turn onwards by the shortest way to the same slight angle on the other side.
      const goal = START_ANGLE + (s === 'back' ? Math.PI : 0);
      const from = turningTo ?? angle;
      turningTo = goal + Math.round((from - goal) / TURN) * TURN;
      if (sideAt(turningTo) !== lastSide) { lastSide = s; on.turned(); }
      draw();
    },
    regionAt(p) {
      const [w, h] = [el.clientWidth, el.clientHeight];
      body.rotation.y = angle;
      body.updateMatrixWorld();
      camera.updateMatrixWorld();
      const meshes = muscles.map((m) => m.mesh);
      let best: { distance: number; object: unknown } | null = null;
      for (const [dx, dy] of [[0, 0], [0, -NEAR], [0, NEAR], [-NEAR, 0], [NEAR, 0]]) {
        ray.setFromCamera(new Vector2((p.x + dx) / (w / 2), -(p.y + dy) / (h / 2)), camera);
        const hit = ray.intersectObjects(meshes)[0];
        // The muscle right under the finger wins, unless a tap between two muscles went through to the far side.
        if (hit && (!best || hit.distance < best.distance - FAR_SIDE)) best = hit;
      }
      return muscles.find((m) => m.mesh === best?.object)?.region ?? null;
    },
    destroy() {
      cancelAnimationFrame(frame);
      clearTimeout(lostTimer);
      document.removeEventListener('visibilitychange', waitForReturn);
      observer.disconnect();
      for (const p of parts) { p.mesh.geometry.dispose(); p.mesh.material.dispose(); }
      renderer.dispose();
      el.remove();
    },
  };
}
