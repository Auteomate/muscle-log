import type { Page } from '@playwright/test';
import { bench, day, entry, expect, fillStorage, freeStorage, hamstrings, pullups, seed, sets, test } from './helpers';

const lit = (r: string, part = 'main') => `.log [data-region="${r}"][data-part="${part}"]`;
const logButton = (page: Page) => page.getByRole('button', { name: 'Log a workout' });
const weight = (page: Page) => page.getByLabel('Weight in kg', { exact: true });
const reps = (page: Page) => page.getByLabel('Reps', { exact: true });
const save = (page: Page) => page.getByRole('button', { name: /^Save set/ });

async function pick(page: Page, query: string, name: string) {
  await page.getByRole('searchbox').fill(query);
  await page.locator('.picker').getByRole('button', { name }).first().click();
}

test('log a set', async ({ page }) => {
  await seed(page);
  await logButton(page).click();
  await pick(page, 'dumbbell bench press', 'Dumbbell Bench Press');
  await weight(page).fill('22,5');
  await reps(page).fill('10');
  await expect(page.locator(lit('mid-chest'))).toHaveCount(0);
  await save(page).click();
  await expect(page.locator(lit('mid-chest'))).toHaveCount(2);
  await expect(page.locator('.saved-set')).toContainText('22.5 kg × 10');
  await expect(weight(page)).toHaveValue('22.5'); // the next set starts from this one
  await page.reload();
  await page.getByRole('button', { name: 'Earlier session' }).click();
  await expect(page.locator('.session-row')).toContainText('1 × 10, 22.5 kg');
});

test('last time', async ({ page }) => {
  await seed(page, { workouts: [day('2026-12-22', bench())] });
  await logButton(page).click();
  await expect(page.locator('.picker .result').first()).toContainText('Dumbbell Bench Press');
  await expect(page.locator('.picker .result').first()).toContainText('3 days ago');
  await page.locator('.picker .result').first().click();
  await expect(page.locator('.last-time')).toHaveText('Last time, 3 days ago: 4 × 10, 22 kg');
  await expect(weight(page)).toHaveValue('22');
  await expect(reps(page)).toHaveValue('10');
  await page.getByRole('button', { name: 'More weight' }).click();
  await page.getByRole('button', { name: 'Fewer reps' }).click();
  await save(page).click();
  await expect(page.locator('.saved-set')).toContainText('22.5 kg × 9');
});

test('an unfinished set is not saved', async ({ page }) => {
  await seed(page);
  await logButton(page).click();
  await pick(page, 'dumbbell bench press', 'Dumbbell Bench Press');
  await weight(page).fill('22');
  await save(page).click();
  await expect(page.getByRole('alert')).toHaveText('Enter the weight and reps.');
  await expect(page.locator('.saved-set')).toHaveCount(0);
});

test('storage failure', async ({ page }) => {
  await seed(page);
  await fillStorage(page);
  await logButton(page).click();
  await pick(page, 'dumbbell bench press', 'Dumbbell Bench Press');
  await weight(page).fill('30');
  await reps(page).fill('7');
  await save(page).click();
  await expect(page.getByRole('alert')).toContainText('Not saved');
  await expect(weight(page)).toHaveValue('30');
  await expect(reps(page)).toHaveValue('7');
  await expect(page.locator(lit('mid-chest'))).toHaveCount(0);
  await freeStorage(page);
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.locator('.saved-set')).toContainText('30 kg × 7');
});

test('forgotten workout', async ({ page }) => {
  await seed(page, { workouts: [day('2026-12-25', pullups())] });
  await logButton(page).click();
  await page.getByLabel('Workout date', { exact: true }).fill('2026-12-20');
  await expect(page.locator('.log-date')).toHaveText('Sunday 20 December');
  await page.getByRole('button', { name: 'Add another exercise' }).click();
  await pick(page, 'dumbbell bench press', 'Dumbbell Bench Press');
  await weight(page).fill('20');
  await reps(page).fill('8');
  await save(page).click();
  await expect(page.locator('.saved-set')).toHaveCount(1);
  await page.getByRole('button', { name: 'Done' }).click();
  await logButton(page).click();
  await expect(page.locator('.log-date')).toHaveText('Today'); // the next live set goes to today
  await expect(page.locator('.saved-set')).toHaveCount(4);
  await expect(page.locator('.exercise-name')).toHaveText('Pullups');
  await page.getByRole('button', { name: 'Done' }).click();
  await page.getByRole('button', { name: 'Earlier session' }).click();
  await page.getByRole('button', { name: 'Earlier session' }).click();
  await expect(page.locator('h1')).toHaveText('Sunday 20 December');
  await expect(page.locator('.session-row')).toContainText('1 × 8, 20 kg');
});

test('a set after midnight stays with the workout, and the next evening starts a new one', async ({ page }) => {
  const live = entry('Pullups', 'Pullups', 'reps', [{ reps: 8, live: true, savedAt: Date.parse('2026-12-25T23:50:00+08:00') }]);
  await page.clock.setFixedTime(new Date('2026-12-26T00:30:00+08:00'));
  await seed(page, { workouts: [day('2026-12-25', live)] });
  await logButton(page).click();
  await expect(page.locator('.log-date')).toHaveText('Friday 25 December');
  await save(page).click();
  await expect(page.locator('.saved-set')).toHaveCount(2);
  await page.clock.setFixedTime(new Date('2026-12-26T18:00:00+08:00')); // the screen was left open
  await save(page).click();
  await expect(page.locator('.log-date')).toHaveText('Today');
  await expect(page.locator('.saved-set')).toHaveCount(1);
});

test('edit and delete', async ({ page }) => {
  await seed(page, { workouts: [day('2026-12-22', bench(3)), day('2026-12-20', pullups())] });
  await page.getByRole('button', { name: 'Earlier session' }).click();
  await page.locator('.session-row').click();
  await expect(page.locator('.log-date')).toHaveText('Tuesday 22 December');
  await page.locator('.saved-set').nth(1).click();
  await page.locator('.edit-set').getByLabel('Reps', { exact: true }).fill('6');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.locator('.saved-set').nth(1)).toContainText('22 kg × 6');
  await page.locator('.saved-set').nth(2).click();
  await page.getByRole('button', { name: 'Delete set' }).click();
  await expect(page.locator('.saved-set')).toHaveCount(2);
  await page.getByRole('button', { name: 'Delete exercise' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
  await expect(page.locator('.saved-set')).toHaveCount(2);
  await page.getByRole('button', { name: 'Delete exercise' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page.locator('.saved-set')).toHaveCount(0);
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.locator('h1')).toHaveText('Past 7 days');
  await page.getByRole('button', { name: 'Earlier session' }).click();
  await expect(page.locator('h1')).toHaveText('Sunday 20 December');
});

test('stretches', async ({ page }) => {
  await seed(page, { workouts: [day('2026-12-25', bench())] });
  await logButton(page).click();
  await page.getByRole('button', { name: 'Add another exercise' }).click();
  await page.getByRole('button', { name: 'Stretches only' }).click();
  await page.getByRole('searchbox').fill('bench');
  await expect(page.locator('.picker .result', { hasText: 'Press' })).toHaveCount(0);
  await pick(page, 'hamstring stretch', 'Hamstring Stretch');
  await page.getByLabel('Seconds', { exact: true }).fill('45');
  await save(page).click();
  await expect(page.locator(lit('biceps-femoris'))).toHaveCount(2);
  await page.getByRole('button', { name: 'Done' }).click();
  await page.getByRole('button', { name: 'Earlier session' }).click();
  await expect(page.locator('.panel-body')).toContainText('StretchesHamstring Stretch1 × 45 sec');
});

test('switch type', async ({ page }) => {
  await seed(page, { workouts: [day('2026-12-22', entry('Plank', 'Plank', 'time', sets(1, { seconds: 60 })))] });
  await logButton(page).click();
  await page.locator('.picker .result').first().click();
  await expect(page.getByLabel('Seconds', { exact: true })).toHaveValue('60');
  await page.getByRole('button', { name: 'Reps', exact: true }).click();
  await reps(page).fill('12');
  await save(page).click();
  await expect(page.locator('.saved-set')).toContainText('12 reps');
  await page.getByRole('button', { name: 'Done' }).click();
  await page.clock.setFixedTime(new Date('2026-12-27T10:00:00+08:00'));
  await page.reload();
  await logButton(page).click();
  await page.locator('.picker .result').first().click();
  await expect(reps(page)).toHaveValue('12');
});

test('cardio is timed in minutes', async ({ page }) => {
  await seed(page);
  await logButton(page).click();
  await pick(page, 'walking treadmill', 'Walking, Treadmill');
  await page.getByLabel('Minutes', { exact: true }).fill('20');
  await save(page).click();
  await expect(page.locator('.saved-set')).toContainText('20 min');
});

test('notes are kept, even when the screen closes straight after typing', async ({ page }) => {
  await seed(page, { workouts: [day('2026-12-25', bench())] });
  await logButton(page).click();
  await page.getByLabel('Note', { exact: true }).fill('Left shoulder clicked');
  await page.goBack();
  await expect(page.locator('.log')).toHaveCount(0);
  await logButton(page).click();
  await expect(page.getByLabel('Note', { exact: true })).toHaveValue('Left shoulder clicked');
  await page.getByLabel('Note', { exact: true }).fill('All fine');
  await save(page).click();
  await expect(page.locator('.saved-set')).toHaveCount(5);
  await page.reload();
  await logButton(page).click();
  await expect(page.getByLabel('Note', { exact: true })).toHaveValue('All fine');
});

const noteBox = (page: Page) => page.getByLabel('Note', { exact: true });
/** The note as it is really stored. */
const storedNotes = (page: Page) => page.evaluate(async () => {
  const db = await new Promise<IDBDatabase>((ok) => { const r = indexedDB.open('muscle-log'); r.onsuccess = () => ok(r.result); });
  const all = await new Promise<any[]>((ok) => { const r = db.transaction('workouts').objectStore('workouts').getAll(); r.onsuccess = () => ok(r.result); });
  db.close();
  return all.flatMap((w) => w.entries.map((e: any) => e.note));
});

test('a note survives tapping straight from it to something that redraws the card', async ({ page }) => {
  await seed(page, { workouts: [day('2026-12-25', bench())] });
  await logButton(page).click();
  await noteBox(page).fill('Left shoulder clicked');
  await page.getByRole('button', { name: 'Reps', exact: true }).tap();
  await expect(noteBox(page)).toHaveValue('Left shoulder clicked');
  await reps(page).fill('8');
  await save(page).tap();
  await expect(page.locator('.saved-set')).toHaveCount(5);
  expect(await storedNotes(page)).toEqual(['Left shoulder clicked']);
  await noteBox(page).fill('Fine again');
  await page.locator('.saved-set').first().tap();
  await expect(noteBox(page)).toHaveValue('Fine again');
  await page.getByRole('button', { name: 'Done' }).tap();
  await expect(page.locator('.log')).toHaveCount(0);
  expect(await storedNotes(page)).toEqual(['Fine again']);
});

test("a note that can't be saved is kept, and says so", async ({ page }) => {
  await seed(page, { workouts: [day('2026-12-25', pullups(), bench())] });
  await fillStorage(page);
  await logButton(page).click();
  await noteBox(page).fill('Left shoulder clicked');
  await page.locator('.log').getByRole('button', { name: /^Pullups/ }).tap(); // another exercise
  await expect(noteBox(page)).toHaveValue('');
  await expect(page.locator('.note-message')).toHaveText('');
  await page.locator('.log').getByRole('button', { name: /^Dumbbell Bench Press/ }).tap();
  await expect(noteBox(page)).toHaveValue('Left shoulder clicked');
  await expect(page.locator('.note-message')).toContainText('Note not saved. Your phone may be out of space.');
  await page.getByRole('button', { name: 'Done' }).tap();
  const unsaved = page.locator('.home').getByRole('button', { name: /^Note not saved/ });
  await expect(unsaved).toContainText('Dumbbell Bench Press');
  await unsaved.tap();
  await expect(noteBox(page)).toHaveValue('Left shoulder clicked');
  await freeStorage(page);
  await page.locator('.note-message').getByRole('button', { name: 'Try again' }).tap();
  await expect(page.locator('.note-message')).toHaveText('');
  expect(await storedNotes(page)).toEqual(['', 'Left shoulder clicked']);
  await page.getByRole('button', { name: 'Done' }).tap();
  await expect(unsaved).toHaveCount(0);
});

test("a deletion that can't be saved says so and changes nothing", async ({ page }) => {
  await seed(page, { workouts: [day('2026-12-25', bench())] });
  await logButton(page).click();
  await fillStorage(page);
  await page.locator('.saved-set').first().click();
  await page.getByRole('button', { name: 'Delete set' }).click();
  await expect(page.locator('.edit-set')).toContainText('Not deleted. Try again.');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('button', { name: 'Delete exercise' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page.locator('.delete-message')).toHaveText('Not deleted. Try again.');
  await expect(page.locator('.saved-set')).toHaveCount(4);
  await freeStorage(page);
  await noteBox(page).fill('Still here');
  await noteBox(page).blur();
  await expect.poll(() => storedNotes(page)).toEqual(['Still here']);
});

test('deleting the only set asks first, because the exercise goes too', async ({ page }) => {
  await seed(page, { workouts: [day('2026-12-25', bench(1))] });
  await logButton(page).click();
  await page.locator('.saved-set').click();
  await page.getByRole('button', { name: 'Delete set' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Dumbbell Bench Press');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  expect(await storedNotes(page)).toHaveLength(1);
  await page.getByRole('button', { name: 'Delete set' }).click();
  await dialog.getByRole('button', { name: 'Delete' }).click();
  await expect.poll(() => storedNotes(page)).toHaveLength(0);
});

test('logging left open overnight moves on to the new day', async ({ page }) => {
  await seed(page, { workouts: [day('2026-12-25', bench())] });
  await logButton(page).click();
  await noteBox(page).fill('Slept badly');
  await weight(page).fill('26');
  await page.clock.setFixedTime(new Date('2026-12-26T08:00:00+08:00'));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(page.locator('.saved-set')).toHaveCount(0);
  await expect(page.locator('.log-date')).toHaveText('Today');
  await expect(page.locator('.last-time')).toContainText('Last time, yesterday');
  await expect(page.getByRole('button', { name: 'Save set 1' })).toBeVisible();
  await expect(weight(page)).toHaveValue('26'); // typed but not saved yet
  await expect(noteBox(page)).toHaveValue('');
  expect(await storedNotes(page)).toEqual(['Slept badly']);
});

test('trying again the next day leaves the note with its own workout', async ({ page }) => {
  await seed(page, { workouts: [day('2026-12-25', bench())] });
  await logButton(page).click();
  await noteBox(page).fill('Yesterday note');
  await noteBox(page).blur();
  await expect.poll(() => storedNotes(page)).toEqual(['Yesterday note']);
  await fillStorage(page);
  await page.clock.setFixedTime(new Date('2026-12-26T18:00:00+08:00'));
  await save(page).click();
  await expect(page.getByRole('alert')).toContainText('Not saved');
  await freeStorage(page);
  await page.getByRole('button', { name: 'Try again' }).first().click();
  await expect(page.locator('.saved-set')).toHaveCount(1);
  expect(await storedNotes(page)).toEqual(['Yesterday note', '']);
});

test('two open copies of the app keep each other\'s sets', async ({ page, context }) => {
  await seed(page, { workouts: [day('2026-12-25', bench())] });
  const tab = await context.newPage();
  await tab.clock.install({ time: new Date('2026-12-25T10:00:00+08:00') });
  await tab.goto(page.url());
  await logButton(tab).click();
  await logButton(page).click();
  await page.getByRole('button', { name: 'Add another exercise' }).click();
  await pick(page, 'pullups', 'Pullups');
  await reps(page).fill('8');
  await save(page).click();
  await expect(tab.locator('.others')).toContainText('Pullups');
  await save(tab).click();
  await expect(tab.locator('.saved-set')).toHaveCount(5);
  await expect(page.locator('.others')).toContainText('5 × 10');
  await page.reload();
  await logButton(page).click();
  await expect(page.locator('.log')).toContainText('Pullups');
  await expect(page.locator('.log')).toContainText('5 × 10');
});

test('back button', async ({ page }) => {
  await seed(page);
  await logButton(page).click();
  await expect(page.locator('.picker')).toBeVisible();
  await pick(page, 'pullups', 'Pullups');
  await reps(page).fill('8');
  await save(page).click();
  await expect(page.locator('.saved-set')).toHaveCount(1);
  await page.getByRole('button', { name: 'Add another exercise' }).click();
  await page.goBack(); // closes the exercise list
  await expect(page.locator('.picker')).toHaveCount(0);
  await expect(page.locator('.log')).toBeVisible();
  await page.goBack(); // closes logging
  await expect(page.locator('.log')).toHaveCount(0);
  await expect(page.locator('h1')).toBeVisible();
  await page.getByRole('button', { name: 'Earlier session' }).click();
  await expect(page.locator('.session-row')).toContainText('1 × 8');
});

test('logging fits a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 620 });
  await seed(page, { workouts: [day('2026-12-22', bench()), day('2026-12-20', hamstrings())] });
  await logButton(page).click();
  await page.locator('.picker .result').first().click();
  await expect(save(page)).toBeInViewport({ ratio: 1 });
  for (let n = 1; n <= 4; n++) await page.getByRole('button', { name: `Save set ${n}` }).click();
  await expect(save(page)).toBeInViewport({ ratio: 1 }); // the next set never slips out of sight
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});

test('a small plate is kept exactly, and the buttons show a clean number', async ({ page }) => {
  await seed(page);
  await page.getByRole('button', { name: 'Log a workout' }).click();
  await page.getByLabel('Search exercises').fill('dumbbell bench press');
  await page.locator('.picker').getByRole('button', { name: /^Dumbbell Bench Press/ }).first().click();
  await weight(page).fill('0.6');
  await page.getByRole('button', { name: 'Less weight' }).click();
  await expect(weight(page)).toHaveValue('0.1');
  await weight(page).fill('1.25');
  await page.getByLabel('Reps', { exact: true }).fill('10');
  await page.getByRole('button', { name: 'Save set 1' }).click();
  await expect(page.locator('.saved-set')).toContainText('1.25 kg × 10');
});
