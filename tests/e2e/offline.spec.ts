import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import type { Page } from '@playwright/test';
import { expect, start, test as base } from './helpers';

const DIST = path.resolve('dist');
const TYPES: Record<string, string> = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.woff2': 'font/woff2',
};

/** A copy of the website that can be updated, or taken away altogether. */
interface Site { url: string; change(file: string, edit: (text: string) => string): void; stop(): void }

const test = base.extend<{ site: Site }>({
  site: async ({}, use) => {
    const changed = new Map<string, string>();
    const server = http.createServer((request, response) => {
      const name = new URL(request.url!, 'http://x').pathname.replace(/^\/muscle-log\//, '') || 'index.html';
      const file = path.join(DIST, name);
      if (!fs.existsSync(file)) { response.writeHead(404).end(); return; }
      response.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
      response.end(changed.get(name) ?? fs.readFileSync(file));
    });
    await new Promise<void>((ok) => server.listen(0, 'localhost', ok));
    const stop = () => { server.close(); server.closeAllConnections(); };
    await use({
      url: `http://localhost:${(server.address() as AddressInfo).port}/muscle-log/`,
      change: (file, edit) => { changed.set(file, edit(fs.readFileSync(path.join(DIST, file), 'utf8'))); },
      stop,
    });
    stop();
  },
});

test.use({ serviceWorkers: 'allow' });

/** Waits until everything is saved on the phone. */
const saved = (page: Page) => page.evaluate(async () => { await navigator.serviceWorker.ready; });

async function logPullups(page: Page) {
  await page.getByRole('button', { name: 'Log a workout' }).click();
  await page.getByRole('searchbox').fill('pullups');
  await page.locator('.result').first().click();
  await page.getByLabel('Reps', { exact: true }).fill('8');
  await page.getByRole('button', { name: 'Save set 1' }).click();
  await expect(page.getByRole('button', { name: 'Save set 2' })).toBeVisible();
}

test('works offline', async ({ page, site }) => {
  await page.goto(site.url);
  await saved(page);
  site.stop();
  await expect(fetch(site.url)).rejects.toThrow();
  await page.reload();
  await page.getByRole('button', { name: 'Glass' }).click();
  await expect(page.locator('.body-pane canvas')).toBeVisible();
  await logPullups(page);
  await page.reload();
  await expect(page.locator('.home')).toContainText('Not worked directly this week');
  await page.getByRole('button', { name: 'Earlier session' }).click();
  await expect(page.locator('.session-row')).toContainText('Pullups1 × 8');
});

test('makes no outside requests', async ({ page, context }) => {
  const asked: string[] = [];
  context.on('request', (r) => asked.push(r.url()));
  await start(page);
  await page.getByRole('button', { name: 'Glass' }).click();
  await expect(page.locator('.body-pane canvas')).toBeVisible();
  await saved(page);
  await logPullups(page);
  await page.getByRole('button', { name: 'Done' }).click();
  await page.getByRole('button', { name: 'Menu' }).click();
  expect(asked.some((url) => url.endsWith('sw.js'))).toBe(true);
  expect(asked.filter((url) => !url.startsWith('http://localhost:4173/muscle-log/') && !url.startsWith('blob:') && !url.startsWith('data:'))).toEqual([]);
});

test('a new version waits', async ({ page, context, site }) => {
  await page.goto(site.url);
  await saved(page);
  await page.reload();
  await page.evaluate(() => { document.body.dataset.same = 'yes'; });
  await logPullups(page);
  site.change('sw.js', (text) => `${text}\n// a newer version`);
  await page.evaluate(async () => { await (await navigator.serviceWorker.ready).update(); });
  await expect.poll(() => page.evaluate(async () => (await navigator.serviceWorker.ready).waiting?.state)).toBe('installed');
  await page.waitForTimeout(500);
  await expect(page.locator('body')).toHaveAttribute('data-same', 'yes');
  await expect(page.getByRole('button', { name: 'Save set 2' })).toBeVisible();
  // It takes over once the app has been closed.
  await page.close();
  const again = await context.newPage();
  await expect.poll(async () => {
    await again.goto('about:blank');
    await again.goto(site.url);
    return again.evaluate(async () => (await navigator.serviceWorker.ready).waiting);
  }).toBeNull();
});

test('can be added to the home screen', async ({ page, request }) => {
  await start(page);
  const href = await page.locator('link[rel=manifest]').getAttribute('href');
  const manifest = await (await request.get(new URL(href!, page.url()).href)).json();
  expect(manifest).toMatchObject({
    name: 'Muscle log', short_name: 'Muscle log', display: 'standalone',
    start_url: '/muscle-log/', scope: '/muscle-log/', theme_color: '#bcd3d6', background_color: '#bcd3d6',
  });
  expect(manifest.icons.map((i: { sizes: string; purpose?: string }) => [i.sizes, i.purpose ?? 'any']))
    .toEqual([['192x192', 'any'], ['512x512', 'any'], ['512x512', 'maskable']]);
  for (const icon of manifest.icons) {
    const png = await (await request.get(new URL(icon.src, new URL(href!, page.url())).href)).body();
    expect(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`).toBe(icon.sizes);
  }
  const apple = await page.locator('link[rel=apple-touch-icon]').getAttribute('href');
  expect((await request.get(new URL(apple!, page.url()).href)).ok()).toBe(true);
});
