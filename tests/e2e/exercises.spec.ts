import type { Page } from '@playwright/test';
import { bench, day, expect, pullups, seed, start, test } from './helpers';

const form = (page: Page) => page.locator('.exercise-form');
/** Sets a whole group, or one muscle, in the form. */
const mark = (page: Page, muscle: string, part: 'Main' | 'Helped' | 'Not used') =>
  form(page).getByRole('group', { name: muscle, exact: true }).getByRole('button', { name: part }).click();

test('add an exercise and log it', async ({ page }) => {
  await seed(page);
  await page.getByRole('button', { name: 'Log a workout' }).click();
  await page.getByRole('searchbox').fill('Band pull-apart thing');
  await page.getByRole('button', { name: 'Add “Band pull-apart thing”' }).click();
  await expect(form(page).getByLabel('Name')).toHaveValue('Band pull-apart thing');
  await form(page).getByRole('button', { name: 'Save exercise' }).click();
  await expect(form(page).getByRole('alert')).toHaveText('Choose at least one main muscle.');
  await mark(page, 'Shoulders', 'Main');
  await mark(page, 'Back', 'Helped');
  await form(page).getByRole('button', { name: 'Save exercise' }).click();
  await expect(form(page)).toHaveCount(0);
  await expect(page.locator('.picker')).toHaveCount(0);
  await expect(page.locator('.exercise-name')).toHaveText('Band pull-apart thing');
  await page.getByRole('button', { name: 'Reps', exact: true }).click();
  await page.getByLabel('Reps', { exact: true }).fill('15');
  await page.getByRole('button', { name: 'Save set 1' }).click();
  await expect(page.locator('.log [data-region="rear-deltoid"][data-part="main"]').first()).toBeAttached();
  await expect(page.locator('.log [data-region="latissimus-dorsi"][data-part="help"]').first()).toBeAttached();
  await page.reload();
  await page.getByRole('button', { name: 'Log a workout' }).click();
  await page.getByRole('button', { name: 'Add another exercise' }).click();
  await expect(page.locator('.result').first()).toContainText('Band pull-apart thing');
});

test('an exercise needs a name', async ({ page }) => {
  await seed(page);
  await page.getByRole('button', { name: 'Log a workout' }).click();
  await page.getByRole('button', { name: 'Add a new exercise' }).click();
  await mark(page, 'Chest', 'Main');
  await form(page).getByLabel('Name').fill('   ');
  await form(page).getByRole('button', { name: 'Save exercise' }).click();
  await expect(form(page).getByRole('alert')).toHaveText('Give the exercise a name.');
});

test("correcting muscles changes past workouts' lighting", async ({ page }) => {
  await seed(page, { workouts: [day('2026-12-24', pullups()), day('2026-12-20', pullups())] });
  await page.getByRole('button', { name: 'Earlier session' }).click();
  await page.locator('.session-row').click();
  await page.getByRole('button', { name: 'Correct muscles' }).click();
  await expect(form(page).getByLabel('Name')).toHaveCount(0); // a built-in exercise keeps its name
  await expect(form(page).getByRole('button', { name: 'Back muscles, one by one', exact: true })).toBeVisible();
  await form(page).getByRole('button', { name: 'Back muscles, one by one', exact: true }).click();
  await expect(form(page).getByRole('group', { name: 'Lats', exact: true }).getByRole('button', { name: 'Main' })).toHaveAttribute('aria-pressed', 'true');
  await mark(page, 'Lats', 'Not used');
  await mark(page, 'Abs', 'Main');
  await form(page).getByRole('button', { name: 'Save muscles' }).click();
  await expect(form(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Done' }).click();
  await page.getByRole('button', { name: 'Earlier session' }).click();
  await expect(page.locator('h1')).toHaveText('Sunday 20 December');
  await expect(page.locator('.home [data-region="upper-abs"][data-part="main"]')).toHaveCount(2);
  await expect(page.locator('.home [data-region="latissimus-dorsi"]:not([data-part=""])')).toHaveCount(0);
});

test('renaming an added exercise shows in history', async ({ page }) => {
  const custom = { id: 'custom:1', name: 'Bnad press', kind: 'strength' as const, equipment: null, muscles: { 'mid-chest': 1 } };
  await seed(page, { custom: [custom], workouts: [day('2026-12-24', { ...bench(), exerciseId: 'custom:1', name: 'Bnad press' })] });
  await page.getByRole('button', { name: 'Earlier session' }).click();
  await page.locator('.session-row').click();
  await page.getByRole('button', { name: 'Edit exercise' }).click();
  await form(page).getByLabel('Name').fill('Band press');
  await form(page).getByRole('button', { name: 'Save exercise' }).click();
  await expect(page.locator('.exercise-name')).toHaveText('Band press');
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.locator('.session-row')).toContainText('Band press');
});

test('back button leaves the form without saving', async ({ page }) => {
  await seed(page);
  await page.getByRole('button', { name: 'Log a workout' }).click();
  await page.getByRole('button', { name: 'Add a new exercise' }).click();
  await expect(form(page)).toBeVisible();
  await page.goBack();
  await expect(form(page)).toHaveCount(0);
  await expect(page.locator('.picker')).toBeVisible();
});

test('credits are shown', async ({ page }) => {
  await start(page);
  await page.getByRole('button', { name: 'Menu' }).click();
  await expect(page.locator('.menu')).toContainText('Muscle map: Humanome (humanome.co), from Z-Anatomy and BodyParts3D, CC BY-SA 4.0');
  await expect(page.locator('.menu')).toContainText('3D body: "Z-Anatomy — The libre 3D atlas of anatomy", CC BY-SA 4.0, based on "BodyParts3D, © The Database Center for Life Science". Adapted for Svitylo 3D Anatomy Atlas, then simplified for this app.');
  await expect(page.getByRole('link', { name: 'CC BY-SA 4.0' })).toHaveAttribute('href', 'https://creativecommons.org/licenses/by-sa/4.0/');
  const licences = await page.getByRole('link', { name: 'Licences' }).getAttribute('href');
  const text = await (await page.request.get(new URL(licences!, page.url()).href)).text();
  for (const notice of ['three.js authors', 'SIL OPEN FONT LICENSE', 'Jake Archibald', 'Copyright (c) 2026 Humanome']) expect(text).toContain(notice);
  await page.goBack();
  await expect(page.locator('.menu')).toHaveCount(0);
});
