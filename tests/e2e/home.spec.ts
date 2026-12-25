import { bench, day, entry, expect, hamstrings, pullups, seed, sets, start, swipe, test } from './helpers';

const title = 'h1';
const lit = (r: string, part: string) => `.home [data-region="${r}"][data-part="${part}"]`;

test('first use', async ({ page }) => {
  await start(page);
  await expect(page.locator(title)).toHaveText('Past 7 days');
  await expect(page.getByText('Log your first workout and the muscles you use will light up here')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Earlier session' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Log a workout' })).toBeVisible();
});

test('past 7 days', async ({ page }) => {
  await seed(page, { workouts: [day('2026-12-25', bench())] });
  const panel = page.locator('.panel');
  await expect(panel).toContainText('Not worked directly this week');
  await expect(page.locator('.missed')).toHaveText('Shoulders, Back, Biceps, Triceps, Abs, Obliques, Lower back, Glutes, Quads, Hamstrings, Calves');
  await expect(page.locator(lit('mid-chest', 'main'))).toHaveCount(2);
  await expect(page.locator(lit('triceps-long-head', 'help')).first()).toBeAttached();
});

test('history', async ({ page }) => {
  await seed(page, { workouts: [day('2026-12-24', pullups()), day('2026-12-22', bench()), day('2026-12-10', bench(2))] });
  const older = page.getByRole('button', { name: 'Earlier session' });
  await older.click();
  await expect(page.locator(title)).toHaveText('Thursday 24 December');
  await expect(page.locator('.panel')).toContainText('Yesterday');
  await swipe(page, '.panel-body', 120);
  await expect(page.locator(title)).toHaveText('Tuesday 22 December');
  await expect(page.locator('.panel')).toContainText('3 days ago');
  await expect(page.locator('.panel')).toContainText('Dumbbell Bench Press');
  await expect(page.locator('.panel')).toContainText('4 × 10, 22 kg');
  await expect(page.locator(lit('mid-chest', 'main'))).toHaveCount(2);
  await expect(page.locator(lit('latissimus-dorsi', 'main'))).toHaveCount(0); // yesterday's pull-ups aren't in this session
  await swipe(page, '.home .body-pane', 120); // on Flat, swiping the body does the same
  await expect(page.locator(title)).toHaveText('Thursday 10 December');
  await expect(older).toBeDisabled();
  await page.getByRole('button', { name: 'Later session' }).click();
  await expect(page.locator(title)).toHaveText('Tuesday 22 December');
});

test('stretched switch', async ({ page }) => {
  await seed(page, { workouts: [day('2026-12-25', bench(), hamstrings())] });
  await page.getByRole('button', { name: 'Stretched' }).click();
  await expect(page.locator('.legend')).toHaveText('Main stretchAlso stretched');
  await expect(page.locator('.panel')).toContainText('Not stretched this week');
  await expect(page.locator('.missed')).not.toContainText('Hamstrings');
  await expect(page.locator(lit('biceps-femoris', 'main'))).toHaveCount(2);
  await expect(page.locator(lit('mid-chest', 'main'))).toHaveCount(0);
  await page.getByRole('button', { name: 'Earlier session' }).click();
  await expect(page.locator('.session-row').first()).toContainText('Hamstring Stretch');
  await page.getByRole('button', { name: 'Trained' }).click();
  await expect(page.locator('.session-row').first()).toContainText('Dumbbell Bench Press');
  await page.getByRole('button', { name: 'Stretched' }).click();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Trained' })).toHaveAttribute('aria-pressed', 'true');
});

test('zoom', async ({ page }) => {
  await seed(page, { workouts: [day('2026-12-25', bench())] });
  const whole = page.getByRole('button', { name: 'Whole body' });
  const picture = page.locator('.home .flat-picture');
  await expect(whole).toBeHidden();
  const b = (await page.locator('.home .body-pane').boundingBox())!;
  await page.mouse.dblclick(b.x + 100, b.y + 150);
  await expect(whole).toBeVisible();
  const zoomed = await picture.getAttribute('style');
  expect(zoomed).toContain('scale(2.5)');
  await page.getByRole('button', { name: 'Earlier session' }).click();
  expect(await picture.getAttribute('style')).toBe(zoomed);
  await whole.click();
  await expect(whole).toBeHidden();
  await page.mouse.dblclick(b.x + 100, b.y + 150);
  await expect(whole).toBeVisible();
  await page.getByRole('button', { name: 'Glass', exact: true }).click();
  await expect(whole).toBeHidden();
});

test('remembers the look', async ({ page }) => {
  await start(page);
  await page.getByRole('button', { name: 'Flat', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Flat', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Flat', exact: true })).toHaveAttribute('aria-pressed', 'true');
});

test('left open overnight', async ({ page }) => {
  await seed(page, { workouts: [day('2026-12-25', bench())] });
  await page.getByRole('button', { name: 'Earlier session' }).click();
  await expect(page.locator('.panel')).toContainText('Today');
  await page.clock.setFixedTime(new Date('2026-12-26T08:00:00+08:00'));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(page.locator('.panel')).toContainText('Yesterday');
});

test('typed text is never markup', async ({ page }) => {
  const name = '<img src=x onerror=alert(1)>';
  const custom = { id: 'custom:1', name, kind: 'strength' as const, equipment: null, muscles: { 'mid-chest': 1 } };
  await seed(page, { custom: [custom], workouts: [day('2026-12-25', entry('custom:1', name, 'weight', sets(1, { reps: 5, weightKg: 5 })))] });
  await page.getByRole('button', { name: 'Earlier session' }).click();
  await expect(page.locator('.session-row')).toContainText(name);
  await expect(page.locator('.panel img')).toHaveCount(0);
});

test('fits small phones without sideways scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 620 });
  await seed(page, { workouts: [day('2026-12-25', bench(), pullups(), hamstrings())] });
  await expect(page.getByRole('button', { name: 'Log a workout' })).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});

test('opens on Flat, without fetching the 3D body', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (r) => asked.push(r.url()));
  await start(page);
  await expect(page.getByRole('button', { name: 'Flat', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.home .flat')).toBeVisible();
  expect(asked.filter((url) => /body3d|glass/.test(url))).toEqual([]);
});

test('colours can fade over 7, 14 or 28 days', async ({ page }) => {
  await seed(page, { workouts: [day('2026-12-15', bench()), day('2026-12-01', pullups())] }); // 10 and 24 days ago
  const chest = page.locator('.home [data-region="mid-chest"][data-part="main"]');
  const lats = page.locator('.home [data-region="latissimus-dorsi"][data-part="main"]');
  const fade = (days: string) => page.locator('.menu').getByRole('group', { name: 'Colours fade over' }).getByRole('button', { name: days });
  const choose = async (days: string) => {
    await page.getByRole('button', { name: 'Menu' }).click();
    await fade(days).click();
    await expect(fade(days)).toHaveAttribute('aria-pressed', 'true');
    await page.goBack();
  };
  await expect(chest).toHaveCount(0);
  await page.getByRole('button', { name: 'Menu' }).click();
  await expect(fade('7 days')).toHaveAttribute('aria-pressed', 'true');
  await page.goBack();

  await choose('14 days');
  await expect(page.locator('h1')).toHaveText('Past 14 days');
  await expect(page.locator('.panel')).toContainText('Colours fade over 14 days');
  await expect(page.locator('.panel')).toContainText('Not worked directly in the past 14 days');
  await expect(page.locator('.missed')).not.toContainText('Chest');
  await expect(page.locator('.missed')).toContainText('Back');
  await expect(chest.first()).toBeAttached();
  await expect(lats).toHaveCount(0);

  await choose('28 days');
  await page.reload(); // it is remembered
  await expect(page.locator('h1')).toHaveText('Past 28 days');
  await expect(lats.first()).toBeAttached();
  await expect(page.locator('.missed')).not.toContainText('Back,');
});
