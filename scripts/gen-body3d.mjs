// Builds the 3D body from Z-Anatomy, as adapted for the Svitylo 3D Anatomy Atlas (CC BY-SA 4.0).
// The source is 70 MB, so it is fetched into .cache/ rather than installed, and the result is committed.
// Run with: node scripts/gen-body3d.mjs
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';

const PACKAGE = '@authorod/svitylo-3d-anatomy-data@1.2.0';
const root = fileURLToPath(new URL('..', import.meta.url));
const cache = `${root}.cache/anatomy`;
const release = `${cache}/package/releases/1.2.0`;

/** Everything fits in a box from this corner, measured in 65,535 equal steps along each side. */
const ORIGIN = [-0.4, -0.05, -0.2];
const STEP = 1.9 / 65535;
/** Rectus abdominis is one mesh. Above this height, in metres, it counts as upper abs. */
const UPPER_ABS = 1.05;
const NOT_SKIN = /eyelash|hairs/;

if (!fs.existsSync(`${release}/manifest.json`)) {
  fs.mkdirSync(cache, { recursive: true });
  const [tarball] = JSON.parse(execFileSync('npm', ['pack', PACKAGE, '--json'], { cwd: cache }));
  execFileSync('tar', ['-xzf', tarball.filename], { cwd: cache });
}

const manifest = JSON.parse(fs.readFileSync(`${release}/manifest.json`, 'utf8'));
const regions = JSON.parse(fs.readFileSync(`${root}scripts/muscle-map-3d.json`, 'utf8'));
await Promise.all([MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });

/** A growing mesh that merges points closer than `grid` metres. */
function mesh(grid) {
  const at = new Map();
  const positions = [];
  const triangles = [];
  return {
    positions, triangles,
    add(points) {
      const t = points.map((p) => {
        const key = p.map((x) => Math.round(x / grid)).join();
        if (!at.has(key)) { at.set(key, positions.length / 3); positions.push(...p); }
        return at.get(key);
      });
      if (new Set(t).size === 3) triangles.push(...t);
    },
  };
}

const chunks = new Map();
/** The source packs many structures into each file, told apart by a number on every point. */
async function readMesh(id) {
  const chunk = manifest.chunks.find((c) => c.meshStart <= id && id < c.meshStart + c.meshCount);
  if (!chunks.has(chunk.id)) {
    const doc = await io.read(`${release}/${chunk.files.standard.path}`);
    const meshes = new Map();
    for (const node of doc.getRoot().listNodes()) {
      const m = node.getWorldMatrix();
      for (const primitive of node.getMesh()?.listPrimitives() ?? []) {
        const position = primitive.getAttribute('POSITION');
        const owner = primitive.getAttribute('_ID');
        const index = primitive.getIndices().getArray();
        const v = [];
        const point = (i) => {
          position.getElement(i, v);
          return [0, 1, 2].map((k) => m[k] * v[0] + m[4 + k] * v[1] + m[8 + k] * v[2] + m[12 + k]);
        };
        for (let i = 0; i < index.length; i += 3) {
          const o = owner.getScalar(index[i]);
          if (!meshes.has(o)) meshes.set(o, mesh(1e-4));
          meshes.get(o).add([0, 1, 2].map((k) => point(index[i + k])));
        }
      }
    }
    chunks.set(chunk.id, meshes);
  }
  return chunks.get(chunk.id).get(id);
}

/** Fewer triangles, and only the points they use. */
function simplify({ positions, triangles }, target, error) {
  const count = Math.min(triangles.length, Math.floor(target) * 3);
  const [kept] = MeshoptSimplifier.simplify(new Uint32Array(triangles), new Float32Array(positions), 3, count, error);
  return compact(positions, [...kept]);
}

function compact(positions, triangles) {
  const moved = new Map();
  const out = { positions: [], triangles: [] };
  for (const v of triangles) {
    if (!moved.has(v)) { moved.set(v, out.positions.length / 3); out.positions.push(...positions.slice(v * 3, v * 3 + 3)); }
    out.triangles.push(moved.get(v));
  }
  return out;
}

const parts = [];
/** Adds a mesh to a named part, starting another piece when one would hold more points than 16 bits can count. */
function addTo(name, m) {
  let part = parts.findLast((p) => p.name === name);
  if (!part || (part.positions.length + m.positions.length) / 3 > 65535) {
    part = { name, positions: [], triangles: [] };
    parts.push(part);
  }
  const base = part.positions.length / 3;
  for (const x of m.positions) part.positions.push(x);
  for (const v of m.triangles) part.triangles.push(v + base);
}

const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const structures = new Map(manifest.structures.map((s) => [s.id, s]));
const ofSystem = (system) => manifest.structures.filter((s) => s.system === system && s.meshes?.length);

for (const [region, names] of Object.entries(regions)) {
  for (const name of names) for (const side of ['l', 'r']) {
    const structure = structures.get(`muscular.${name}_${side}`);
    if (!structure) throw new Error(`No mesh for ${name} (${side})`);
    for (const id of structure.meshes) {
      const source = await readMesh(id);
      let m = simplify(source, clamp((source.triangles.length / 3) * 0.12, 120, 900), 0.02);
      if (name === 'rectus_abdominis_muscle') {
        const height = (i) => [0, 1, 2].reduce((sum, k) => sum + m.positions[m.triangles[i + k] * 3 + 1], 0) / 3;
        const half = [];
        for (let i = 0; i < m.triangles.length; i += 3) {
          if (height(i) > UPPER_ABS === (region === 'upper-abs')) half.push(...m.triangles.slice(i, i + 3));
        }
        m = compact(m.positions, half);
      }
      addTo(region, m);
    }
  }
}

// The skin comes in pieces. Joining them before simplifying keeps their borders from showing as lines.
const skin = mesh(1e-4);
for (const s of ofSystem('regions').filter((s) => !NOT_SKIN.test(s.id))) for (const id of s.meshes) {
  const { positions, triangles } = await readMesh(id);
  const point = (v) => positions.slice(v * 3, v * 3 + 3);
  for (let i = 0; i < triangles.length; i += 3) skin.add([0, 1, 2].map((k) => point(triangles[i + k])));
}
addTo('skin', simplify(skin, 26000, 0.01));

for (const s of ofSystem('skeletal')) for (const id of s.meshes) {
  const source = await readMesh(id);
  if (source) addTo('bones', simplify(source, clamp((source.triangles.length / 3) * 0.12, 40, 1500), 0.02));
}

const pack = (x, axis) => {
  const n = Math.round((x - ORIGIN[axis]) / STEP);
  if (n < 0 || n > 65535) throw new Error('A point falls outside the box');
  return n;
};
const bin = Buffer.concat(parts.flatMap((p) => [
  Buffer.from(Uint16Array.from(p.positions, (x, i) => pack(x, i % 3)).buffer),
  Buffer.from(Uint16Array.from(p.triangles).buffer),
]));
const header = {
  origin: ORIGIN, step: STEP,
  parts: parts.map((p) => ({ name: p.name, vertices: p.positions.length / 3, indices: p.triangles.length })),
};
fs.mkdirSync(`${root}public`, { recursive: true });
fs.writeFileSync(`${root}public/body3d.bin`, bin);
fs.writeFileSync(`${root}public/body3d.json`, `${JSON.stringify(header)}\n`);
const triangles = header.parts.reduce((n, p) => n + p.indices / 3, 0);
console.log(`${triangles} triangles, ${(bin.length / 1e6).toFixed(2)} MB, ${(zlib.gzipSync(bin).length / 1e6).toFixed(2)} MB compressed`);
