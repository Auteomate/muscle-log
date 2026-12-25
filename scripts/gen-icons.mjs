// Draws the home screen icons from the Glass body, with the chest and shoulders lit.
// Run `npm run build && npm run preview` first, then `node scripts/gen-icons.mjs`.
import fs from 'node:fs';
import { chromium } from '@playwright/test';

const GROUND = '#bcd3d6';
const LIT = ['upper-chest', 'mid-chest', 'front-deltoid', 'side-deltoid'];

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1400, height: 2600 }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
await page.goto('http://localhost:4173/muscle-log/');
await page.locator('.body-pane canvas').waitFor();
await page.evaluate(async (regions) => {
  const db = await new Promise((ok) => { const r = indexedDB.open('muscle-log'); r.onsuccess = () => ok(r.result); });
  const tx = db.transaction(['workouts', 'custom'], 'readwrite');
  const now = new Date();
  const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
  tx.objectStore('custom').put({ id: 'custom:icon', name: 'Icon', kind: 'strength', equipment: null, muscles: Object.fromEntries(regions.map((r) => [r, 1])) });
  tx.objectStore('workouts').put({ day, entries: [{ id: 'a', exerciseId: 'custom:icon', name: 'Icon', type: 'reps', note: '',
    sets: Array.from({ length: 6 }, () => ({ reps: 10, savedAt: Date.now(), live: true })) }] });
  await new Promise((ok) => { tx.oncomplete = ok; });
  db.close();
}, LIT);
await page.reload();
await page.locator('.body-pane canvas').waitFor();
await page.waitForTimeout(500);
const box = await page.locator('.body-pane canvas').boundingBox();
// The body starts at a slight angle. This drag turns it to face forwards.
await page.mouse.move(700, box.y + 300);
await page.mouse.down();
await page.mouse.move(741, box.y + 300, { steps: 8 });
await page.mouse.up();
await page.waitForTimeout(500);
const png = (await page.screenshot({ clip: box })).toString('base64');

/** Crops a square around the lit muscles. `room` is its width compared with theirs. */
const icon = (size, room) => page.evaluate(async ([data, size, room, ground]) => {
  const image = new Image();
  image.src = `data:image/png;base64,${data}`;
  await image.decode();
  const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size });
  const g = canvas.getContext('2d');
  g.fillStyle = ground;
  g.fillRect(0, 0, size, size);
  g.imageSmoothingQuality = 'high';
  const whole = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height }).getContext('2d');
  whole.drawImage(image, 0, 0);
  const pixels = whole.getImageData(0, 0, image.width, image.height).data;
  let [left, right, top, bottom] = [Infinity, 0, Infinity, 0];
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i] < 150 || pixels[i + 1] > 90) continue;
    const [x, y] = [(i / 4) % image.width, Math.floor(i / 4 / image.width)];
    [left, right, top, bottom] = [Math.min(left, x), Math.max(right, x), Math.min(top, y), Math.max(bottom, y)];
  }
  const side = (right - left) * room;
  g.drawImage(image, (left + right - side) / 2, (top + bottom - side) / 2, side, side, 0, 0, size, size);
  return canvas.toDataURL('image/png').split(',')[1];
}, [png, size, room, GROUND]);

for (const [name, size, room] of [['icon-192', 192, 1.2], ['icon-512', 512, 1.2], ['icon-512-maskable', 512, 1.5]]) {
  fs.writeFileSync(new URL(`../public/icons/${name}.png`, import.meta.url), Buffer.from(await icon(size, room), 'base64'));
}
await browser.close();
