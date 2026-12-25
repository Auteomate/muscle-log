import type { Page } from '@playwright/test';
import { bench, day, expect, pullups, seed, swipe, test } from './helpers';

const canvas = (page: Page) => page.locator('.body-pane canvas');
const glass = { settings: { look: 'glass' as const } };

/** Where on the page the 3D picture has pixels of a colour. */
async function pixels(page: Page, colour: 'red' | 'green'): Promise<{ x: number; y: number }[]> {
  await page.waitForTimeout(900); // let turning and fading finish
  const box = (await canvas(page).boundingBox())!;
  const png = (await page.screenshot({ clip: box, scale: 'css' })).toString('base64');
  const found = await page.evaluate(async ([data, want]) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const c = document.createElement('canvas');
    [c.width, c.height] = [image.width, image.height];
    const g = c.getContext('2d')!;
    g.drawImage(image, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    const out: { x: number; y: number }[] = [];
    for (let i = 0; i < d.length; i += 4) {
      const hit = want === 'red' ? d[i] > 150 && d[i + 1] < 90 : d[i + 1] > d[i] + 40 && d[i + 1] > d[i + 2] + 40; // the glass edges are teal
      if (hit) out.push({ x: (i / 4) % c.width, y: Math.floor(i / 4 / c.width) });
    }
    return out;
  }, [png, colour] as const);
  return found.map((p) => ({ x: p.x + box.x, y: p.y + box.y }));
}
const middle = <T>(items: T[]) => items[Math.floor(items.length / 2)];

test('glass appears', async ({ page }) => {
  await seed(page, { workouts: [day('2026-12-25', bench())], ...glass });
  await expect(canvas(page)).toBeVisible();
  await expect(page.locator('.home .flat')).toBeHidden();
  expect((await pixels(page, 'red')).length).toBeGreaterThan(200);
  await page.getByRole('button', { name: 'Stretched' }).click();
  expect(await pixels(page, 'red')).toHaveLength(0);
});

test('turn', async ({ page }) => {
  await seed(page, { workouts: [day('2026-12-25', bench()), day('2026-12-22', pullups())], ...glass });
  await expect(canvas(page)).toBeVisible();
  const before = await canvas(page).screenshot();
  await swipe(page, '.home .body-pane', 60);
  await expect(page.locator('h1')).toHaveText('Past 7 days');
  await page.waitForTimeout(300);
  expect(before.equals(await canvas(page).screenshot())).toBe(false);
  await page.getByRole('button', { name: 'See the back' }).click();
  await expect(page.getByRole('button', { name: 'See the front' })).toBeVisible();
});

test('tap in 3D', async ({ page }) => {
  await seed(page, { workouts: [day('2026-12-25', bench())], ...glass });
  await expect(canvas(page)).toBeVisible();
  const chest = middle(await pixels(page, 'red'));
  await page.mouse.click(chest.x, chest.y);
  const heading = page.locator('.muscle-sheet h2');
  await expect(heading).toHaveText('Middle chest');
  expect((await pixels(page, 'green')).length).toBeGreaterThan(200);
  expect(await pixels(page, 'red')).toHaveLength(0);
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  expect((await pixels(page, 'red')).length).toBeGreaterThan(200);
  expect(await pixels(page, 'green')).toHaveLength(0);
  await page.getByRole('button', { name: 'See the back' }).click();
  await page.waitForTimeout(900);
  await page.mouse.click(chest.x, chest.y);
  await expect(heading).toBeVisible();
  await expect(heading).not.toHaveText('Middle chest');
});

test('a tap that just misses a muscle picks the one beside it, not one behind', async ({ page }) => {
  await seed(page, { workouts: [day('2026-12-25', bench())], ...glass });
  await expect(canvas(page)).toBeVisible();
  await page.waitForTimeout(900);
  const b = (await canvas(page).boundingBox())!;
  await page.mouse.click(b.x + b.width * 0.46, b.y + b.height * 0.27); // the breastbone, between the two sides of the chest
  await expect(page.locator('.muscle-sheet h2')).toHaveText(/chest/i);
});

test('panel first', async ({ page }) => {
  await seed(page, { workouts: [day('2026-12-25', bench())], ...glass });
  await page.route('**/body3d.bin', async (route) => {
    await new Promise((r) => setTimeout(r, 2500));
    await route.continue();
  });
  await page.reload();
  await expect(page.getByRole('button', { name: 'Log a workout' })).toBeVisible({ timeout: 1000 });
  await expect(page.locator('.home .flat')).toBeVisible({ timeout: 1000 });
  await expect(page.getByText('Loading the 3D body…')).toBeVisible();
  await expect(canvas(page)).toBeVisible({ timeout: 8000 });
  await expect(page.getByText('Loading the 3D body…')).toBeHidden();
});

test('no 3D', async ({ page }) => {
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext as any;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
      return kind.startsWith('webgl') ? null : get.call(this, kind, ...rest);
    } as any;
  });
  await seed(page, { workouts: [day('2026-12-25', bench())], ...glass });
  await expect(page.getByText("This phone can't show the 3D body, so you're seeing Flat.")).toBeVisible();
  await expect(page.locator('.home [data-region="mid-chest"][data-part="main"]').first()).toBeVisible();
  await page.getByRole('button', { name: 'Flat', exact: true }).click();
  await expect(page.getByText("This phone can't show the 3D body")).toBeHidden();
});

const loseGlass = (page: Page) =>
  canvas(page).evaluate((c: HTMLCanvasElement) => c.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext());

test('3D that stops working starts again once, then falls back to Flat', async ({ page }) => {
  await seed(page, { workouts: [day('2026-12-25', bench())], ...glass });
  await expect(canvas(page)).toBeVisible();
  await canvas(page).evaluate((c) => { c.dataset.old = 'yes'; });
  await loseGlass(page);
  await page.clock.runFor(4000);
  await expect(page.locator('.body-pane canvas:not([data-old])')).toBeVisible();
  expect((await pixels(page, 'red')).length).toBeGreaterThan(200);
  await loseGlass(page);
  await page.clock.runFor(4000);
  await expect(page.getByText("This phone can't show the 3D body, so you're seeing Flat.")).toBeVisible();
  await expect(page.locator('.home .flat')).toBeVisible();
});

test('3D lost while the app is in the background is given time to come back', async ({ page }) => {
  await seed(page, { workouts: [day('2026-12-25', bench())], ...glass });
  await expect(canvas(page)).toBeVisible();
  await canvas(page).evaluate((c) => { c.dataset.old = 'yes'; });
  const hide = (hidden: boolean) => page.evaluate((hidden) => {
    Object.defineProperty(document, 'hidden', { value: hidden, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
  await hide(true);
  await canvas(page).evaluate((c: HTMLCanvasElement) => {
    const lose = c.getContext('webgl2')!.getExtension('WEBGL_lose_context')!;
    (window as any).restore = () => lose.restoreContext();
    lose.loseContext();
  });
  await page.clock.runFor(60_000);
  await hide(false);
  await page.clock.runFor(500);
  await page.evaluate(() => (window as any).restore());
  await page.clock.runFor(4000);
  await expect(page.locator('.body-pane canvas[data-old]')).toBeVisible();
  expect((await pixels(page, 'red')).length).toBeGreaterThan(200);
});

test('3D that comes straight back carries on', async ({ page }) => {
  await seed(page, { workouts: [day('2026-12-25', bench())], ...glass });
  await expect(canvas(page)).toBeVisible();
  await canvas(page).evaluate(async (c: HTMLCanvasElement) => {
    const lose = c.getContext('webgl2')!.getExtension('WEBGL_lose_context')!;
    lose.loseContext();
    await new Promise((r) => setTimeout(r, 200));
    lose.restoreContext();
  });
  await page.clock.runFor(4000);
  expect((await pixels(page, 'red')).length).toBeGreaterThan(200);
});

test('logging uses the glass body, facing the muscles worked, and hands it back', async ({ page }) => {
  await seed(page, { ...glass });
  await expect(canvas(page)).toBeVisible();
  await page.getByRole('button', { name: 'Log a workout' }).click();
  await page.getByRole('searchbox').fill('pullups');
  await page.locator('.result').first().click();
  await expect(page.locator('.log canvas')).toBeVisible();
  await expect(page.locator('.log').getByRole('button', { name: 'See the front' })).toBeVisible();
  await page.getByLabel('Reps', { exact: true }).fill('8');
  expect(await pixels(page, 'red')).toHaveLength(0);
  await page.getByRole('button', { name: 'Save set 1' }).click();
  expect((await pixels(page, 'red')).length).toBeGreaterThan(100);
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.locator('.home canvas')).toBeVisible();
  expect((await pixels(page, 'red')).length).toBeGreaterThan(100);
});
