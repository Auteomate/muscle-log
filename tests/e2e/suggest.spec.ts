import type { Page } from '@playwright/test';
import { bench, day, expect, hamstrings, pullups, seed, test } from './helpers';

/** Taps the middle of a muscle's biggest shape on the Flat body. */
async function tapMuscle(page: Page, region: string, times = 1) {
  const b = (await page.locator(`.home [data-region="${region}"]`).last().boundingBox())!;
  for (let i = 0; i < times; i++) await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
}
const sheet = (page: Page) => page.locator('.muscle-sheet');
const heading = (page: Page) => sheet(page).getByRole('heading', { level: 2 });
const three = [day('2026-12-24', pullups()), day('2026-12-22', bench()), day('2026-12-20', hamstrings())];

test('tap a muscle', async ({ page }) => {
  await seed(page, { workouts: three });
  await tapMuscle(page, 'mid-chest');
  await expect(heading(page)).toHaveText('Middle chest');
  await expect(sheet(page)).toContainText('Last worked directly 3 days ago');
  await expect(sheet(page).locator('.result').first()).toHaveText('Dumbbell Bench Press3 days ago');
  await expect(page.locator('[data-selected]')).toHaveCount(2);
  await expect(page.locator('[data-region="mid-chest"]').first()).toHaveCSS('fill', 'rgb(15, 157, 76)');
  await tapMuscle(page, 'latissimus-dorsi');
  await expect(heading(page)).toHaveText('Lats');
  await expect(sheet(page)).toContainText('Last worked directly yesterday');
  await expect(page.locator('[data-selected][data-region="mid-chest"]')).toHaveCount(0);
  await sheet(page).getByRole('button', { name: 'Close', exact: true }).click();
  await expect(sheet(page)).toHaveCount(0);
  await expect(page.locator('[data-selected]')).toHaveCount(0);
  await expect(page.locator('[data-region="mid-chest"]').first()).not.toHaveCSS('fill', 'rgb(15, 157, 76)');
});

test('start from a suggestion', async ({ page }) => {
  await seed(page, { workouts: three });
  await page.getByRole('button', { name: 'Earlier session' }).click();
  await page.getByRole('button', { name: 'Earlier session' }).click();
  await tapMuscle(page, 'mid-chest');
  await sheet(page).locator('.result', { hasText: 'Dumbbell Bench Press' }).first().click();
  await expect(page.locator('.log-date')).toHaveText('Today');
  await expect(page.locator('.exercise-name')).toHaveText('Dumbbell Bench Press');
  await page.getByRole('button', { name: 'Save set 1' }).click();
  await page.goBack();
  await expect(page.locator('.log')).toHaveCount(0);
  await expect(sheet(page)).toHaveCount(0);
  await expect(page.locator('h1')).toHaveText('Tuesday 22 December'); // still on the session that was showing
});

test('stretched view', async ({ page }) => {
  await seed(page, { workouts: three });
  await page.getByRole('button', { name: 'Stretched' }).click();
  await tapMuscle(page, 'biceps-femoris');
  await expect(sheet(page)).toContainText('Last stretched 5 days ago');
  await expect(sheet(page)).toContainText('Stretches for it');
  await expect(sheet(page).locator('.result').first()).toContainText('Hamstring Stretch');
  await tapMuscle(page, 'mid-chest');
  await expect(sheet(page)).toContainText('Not stretched yet');
});

test('long lists', async ({ page }) => {
  await seed(page);
  await tapMuscle(page, 'mid-chest');
  await expect(sheet(page)).toContainText('Not worked directly yet');
  await expect(sheet(page).locator('.result')).toHaveCount(8);
  await sheet(page).getByRole('button', { name: 'Show all 65' }).click();
  await expect(sheet(page).locator('.result')).toHaveCount(65);
});

test('a muscle few exercises work directly also shows what helps', async ({ page }) => {
  await seed(page);
  await tapMuscle(page, 'serratus-anterior');
  await expect(sheet(page)).toContainText('Works it directly');
  await expect(sheet(page)).toContainText('Helps work it');
});

test('zoom still works', async ({ page }) => {
  await seed(page, { workouts: three });
  await tapMuscle(page, 'mid-chest', 2);
  await expect(page.locator('.flat-picture')).toHaveAttribute('style', /scale\(2\.5\)/);
  await page.waitForTimeout(500);
  await expect(sheet(page)).toHaveCount(0);
  await tapMuscle(page, 'mid-chest');
  await expect(heading(page)).toHaveText('Middle chest');
  await tapMuscle(page, 'mid-chest', 2);
  await expect(page.locator('.flat-picture')).toHaveAttribute('style', /scale\(1\)/);
  await expect(sheet(page)).toHaveCount(1);
});

test('back button closes the suggestions, not the app', async ({ page }) => {
  await seed(page, { workouts: three });
  await tapMuscle(page, 'mid-chest');
  await expect(sheet(page)).toHaveCount(1);
  await page.goBack();
  await expect(sheet(page)).toHaveCount(0);
  await expect(page.locator('[data-selected]')).toHaveCount(0);
  await expect(page.locator('h1')).toHaveText('Past 7 days');
});

test('small phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 620 });
  await seed(page, { workouts: three });
  await tapMuscle(page, 'soleus'); // low on the body, where a tall sheet would cover it
  await expect(heading(page)).toBeInViewport({ ratio: 1 });
  const muscle = (await page.locator('.home [data-region="soleus"]').last().boundingBox())!;
  const top = (await sheet(page).boundingBox())!.y;
  expect(muscle.y + muscle.height).toBeLessThanOrEqual(top);
  await expect(sheet(page).locator('.result').first()).toBeInViewport({ ratio: 1 });
});
