import fs from 'node:fs';
import type { Page } from '@playwright/test';
import { bench, day, expect, pullups, seed, start, test } from './helpers';

const openMenu = (page: Page) => page.getByRole('button', { name: 'Menu' }).click();
const upload = (page: Page, text: string, name = 'backup.json') =>
  page.locator('input[type=file]').setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from(text) });
const sample = fs.readFileSync(new URL('../fixtures/backup-v1.json', import.meta.url), 'utf8');

async function download(page: Page): Promise<{ name: string; text: string }> {
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download backup' }).click()]);
  return { name: file.suggestedFilename(), text: fs.readFileSync(await file.path(), 'utf8') };
}

test('download then upload on an empty phone gives the same history', async ({ page, browser }) => {
  await seed(page, { workouts: [day('2026-12-24', bench(), pullups()), day('2026-12-20', { ...bench(3), note: 'Heavy' })] });
  await openMenu(page);
  await expect(page.locator('.menu')).toContainText('Never downloaded');
  const file = await download(page);
  expect(file.name).toBe('muscle-log-backup-2026-12-25.json');
  await expect(page.locator('.menu')).toContainText('Last downloaded 25 December');

  const other = await (await browser.newContext()).newPage(); // another phone
  await other.goto(page.url());
  await openMenu(other);
  await upload(other, file.text);
  await expect(other.getByRole('status').filter({ hasText: 'Restored' })).toHaveText('Restored 2 workouts.');
  await other.getByRole('button', { name: 'Close', exact: true }).click();
  await other.getByRole('button', { name: 'Earlier session' }).click();
  await expect(other.locator('.session-row').nth(0)).toContainText('Dumbbell Bench Press4 × 10, 22 kg');
  await expect(other.locator('.session-row').nth(1)).toContainText('Pullups4 × 8');
  await other.reload();
  await other.getByRole('button', { name: 'Earlier session' }).click();
  await other.getByRole('button', { name: 'Earlier session' }).click();
  await expect(other.locator('h1')).toContainText('Sunday 20 December');
  await other.context().close();
});

test('upload asks before replacing, and Cancel changes nothing', async ({ page }) => {
  await seed(page, { workouts: [day('2026-12-24', bench())] });
  await openMenu(page);
  await upload(page, sample);
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Replace your workouts?');
  await expect(dialog).toContainText('This backup has 2 workouts, from 20 December 2026 to 25 December 2026. It will replace the 1 workout on this phone.');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await page.goBack();
  await page.getByRole('button', { name: 'Earlier session' }).click();
  await expect(page.locator('h1')).toHaveText('Thursday 24 December');
  await openMenu(page);
  await upload(page, sample); // the same file can be chosen again
  await dialog.getByRole('button', { name: 'Replace' }).click();
  await expect(page.locator('.menu')).toContainText('Restored 2 workouts.');
  await page.goBack();
  await page.getByRole('button', { name: 'Earlier session' }).click();
  await expect(page.locator('h1')).toHaveText('Friday 25 December');
});

test('a damaged file shows its message and changes nothing', async ({ page }) => {
  await seed(page, { workouts: [day('2026-12-24', bench())] });
  await openMenu(page);
  await upload(page, sample.slice(0, 500));
  await expect(page.locator('.menu')).toContainText('This file is damaged or incomplete.');
  await upload(page, '{"photos":[]}');
  await expect(page.locator('.menu')).toContainText("This isn't a Muscle log backup.");
  await page.goBack();
  await page.getByRole('button', { name: 'Earlier session' }).click();
  await expect(page.locator('h1')).toHaveText('Thursday 24 December');
});

test('last download date shows', async ({ page }) => {
  await seed(page, { settings: { lastBackupAt: Date.parse('2025-11-03T09:00:00+08:00') } });
  await openMenu(page);
  await expect(page.locator('.menu')).toContainText('Last downloaded 3 November 2025');
});

test('an empty phone restores without asking', async ({ page }) => {
  await start(page);
  await openMenu(page);
  await upload(page, sample);
  await expect(page.locator('.menu')).toContainText('Restored 2 workouts.');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('a backup that came through another app can be chosen and restored', async ({ page }) => {
  await start(page);
  await openMenu(page);
  // Android hides files whose type isn't asked for, and labels a .json from WhatsApp as something else.
  await expect(page.locator('input[type=file]')).not.toHaveAttribute('accept');
  await page.locator('input[type=file]').setInputFiles({
    name: 'DOC-20261227-WA0001', mimeType: 'application/octet-stream', buffer: Buffer.from(`\uFEFF${sample}`),
  });
  await expect(page.locator('.menu')).toContainText('Restored 2 workouts.');
});

test('a photo chosen by mistake is turned down, and changes nothing', async ({ page }) => {
  await seed(page, { workouts: [day('2026-12-24', bench())] });
  await openMenu(page);
  await page.locator('input[type=file]').setInputFiles({ name: 'IMG.jpg', mimeType: 'image/jpeg', buffer: fs.readFileSync('public/icons/icon-512.png') });
  await expect(page.locator('.menu-status')).toHaveText("This isn't a Muscle log backup.");
  await page.goBack();
  await page.getByRole('button', { name: 'Earlier session' }).click();
  await expect(page.locator('h1')).toHaveText('Thursday 24 December');
});
