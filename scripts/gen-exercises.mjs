// Builds the exercise list and the Flat body artwork from the muscle-map package.
// Run with: node scripts/gen-exercises.mjs
import fs from 'node:fs';
import { back, find, front } from 'muscle-map';
import { exercises } from 'muscle-map/exercises';

const here = (p) => new URL(p, import.meta.url);
const read = (p) => JSON.parse(fs.readFileSync(here(p), 'utf8'));
const regions = new Set(Object.keys(read('./muscle-map-3d.json')));
const common = new Set(read('./common-exercises.json'));

const kindOf = (category) => ({ stretching: 'stretch', cardio: 'cardio' })[category] ?? 'strength';

const list = exercises.map((e) => {
  const muscles = {};
  for (const [name, strength] of Object.entries(e.muscles)) {
    // find() also returns 'chest' and 'lower-back', which are groups, not regions.
    for (const r of find(name)) if (regions.has(r)) muscles[r] = Math.max(muscles[r] ?? 0, strength);
  }
  const isCommon = common.delete(e.id);
  return { id: e.id, name: e.name, kind: kindOf(e.category), equipment: e.equipment ?? null, muscles, ...(isCommon && { common: true }) };
});
if (common.size) throw new Error(`Not in the exercise list: ${[...common].join(', ')}`);

const map = ({ width, height, outline, regions }) => ({ width, height, outline, regions });
fs.writeFileSync(here('../src/data-gen/exercises.json'), `[\n${list.map((e) => JSON.stringify(e)).join(',\n')}\n]\n`);
fs.writeFileSync(here('../src/data-gen/flat-body.json'), `${JSON.stringify({ front: map(front), back: map(back) })}\n`);
console.log(`${list.length} exercises, ${front.regions.length + back.regions.length} shapes`);
