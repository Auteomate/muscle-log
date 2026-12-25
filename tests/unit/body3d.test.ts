import fs from 'node:fs';
import zlib from 'node:zlib';
import { beforeAll, expect, test } from 'vitest';
import { REGIONS } from '../../src/domain/muscles';

const file = (name: string) => new URL(`../../public/${name}`, import.meta.url);

interface Header { origin: number[]; step: number; parts: { name: string; vertices: number; indices: number }[] }
let header: Header;
let bin: Buffer;
/** Every point of each part, in metres. */
const points = new Map<string, number[][]>();

beforeAll(() => {
  header = JSON.parse(fs.readFileSync(file('body3d.json'), 'utf8'));
  bin = fs.readFileSync(file('body3d.bin'));
  let at = 0;
  for (const p of header.parts) {
    const list = points.get(p.name) ?? [];
    for (let v = 0; v < p.vertices; v++) list.push([0, 1, 2].map((k) => header.origin[k] + bin.readUInt16LE(at + (v * 3 + k) * 2) * header.step));
    points.set(p.name, list);
    at += (p.vertices * 3 + p.indices) * 2;
  }
});

const mean = (part: string, axis: number) => {
  const all = points.get(part)!;
  return all.reduce((sum, p) => sum + p[axis], 0) / all.length;
};

test('every region has a part, plus skin and bones', () =>
  expect([...points.keys()].sort()).toEqual([...REGIONS, 'skin', 'bones'].sort()));

test('the .bin length matches the .json exactly', () => {
  expect(bin.length).toBe(header.parts.reduce((n, p) => n + (p.vertices * 3 + p.indices) * 2, 0));
  for (const p of header.parts) expect(p.vertices).toBeLessThanOrEqual(65535);
});

test('triangles only use points that exist', () => {
  let at = 0;
  for (const p of header.parts) {
    at += p.vertices * 6;
    let highest = 0;
    for (let i = 0; i < p.indices; i++) highest = Math.max(highest, bin.readUInt16LE(at + i * 2));
    expect(highest, p.name).toBeLessThan(p.vertices);
    at += p.indices * 2;
  }
});

test('it is under 1.3 MB to download', () => expect(zlib.gzipSync(bin).length).toBeLessThan(1_300_000));

test('muscles are the right way up and the right way round', () => {
  expect(mean('upper-trapezius', 1)).toBeGreaterThan(mean('middle-trapezius', 1));
  expect(mean('middle-trapezius', 1)).toBeGreaterThan(mean('lower-trapezius', 1));
  expect(mean('upper-abs', 1)).toBeGreaterThan(mean('lower-abs', 1));
  expect(mean('latissimus-dorsi', 2)).toBeLessThan(mean('mid-chest', 2));
});

test('each region is on both sides', () => {
  for (const r of REGIONS) {
    expect(points.get(r)!.some((p) => p[0] < -0.005), r).toBe(true);
    expect(points.get(r)!.some((p) => p[0] > 0.005), r).toBe(true);
  }
});

test('the body is a real height, standing on the floor', () => {
  const heights = points.get('skin')!.map((p) => p[1]);
  const [low, high] = [heights.reduce((a, b) => Math.min(a, b)), heights.reduce((a, b) => Math.max(a, b))];
  expect(Math.abs(low)).toBeLessThan(0.03);
  expect(high - low).toBeGreaterThan(1.6);
  expect(high - low).toBeLessThan(1.85);
});
