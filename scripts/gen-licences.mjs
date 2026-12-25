// Collects the licence notices that must travel with the published app.
// Run with: node scripts/gen-licences.mjs, after changing a dependency.
import fs from 'node:fs';

const PARTS = [
  ['three (3D drawing)', 'three'],
  ['idb (saving on the phone)', 'idb'],
  ['Workbox (working offline)', 'workbox-core'],
  ['muscle-map (exercise list)', 'muscle-map'],
  ['Familjen Grotesk (font)', '@fontsource-variable/familjen-grotesk'],
];
const text = PARTS.map(([title, name]) => {
  const notice = fs.readFileSync(new URL(`../node_modules/${name}/LICENSE`, import.meta.url), 'utf8').trim();
  return `${title}\n${'='.repeat(title.length)}\n\n${notice}\n`;
});
fs.writeFileSync(new URL('../public/licences.txt', import.meta.url), text.join('\n\n'));
