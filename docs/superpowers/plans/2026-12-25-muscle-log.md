# Muscle log Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a home screen web app that opens on a see-through human body, logs workouts and stretches, lights up the muscles they used, and suggests exercises for any muscle that is tapped.

**Architecture:** Pure rules (dates, muscles, exercises, lighting, backup) live in `src/domain` with no browser code, so they are tested alone. `src/data` saves to IndexedDB. `src/body` draws the two looks behind one `BodyView` interface, and `src/ui` holds the screens. Body artwork and the exercise list are generated once by scripts and committed, so building the app never downloads the 70 MB anatomy source.

**Tech Stack:** TypeScript 7.1, Vite 8.4, three.js 0.188, idb 8.0, vite-plugin-pwa 2.0, Vitest 5.1, Playwright 1.66, Node 22. No interface framework.

**Spec:** `docs/superpowers/specs/2026-12-25-muscle-log-design.md`

**Starting files:** this folder (`/mnt/project-files/muscle-log/`) holds the spec, `scripts/muscle-map-3d.json`, `scripts/common-exercises.json` (124 ids of well-known exercises), and `reference/`. `reference/mockup/` is the approved look and gestures. `reference/body3d-prototype.mjs` is a working proof of Task 10. Both are throwaway code: copy values and behaviour from them, not structure, and don't commit `reference/`.

## Global Constraints

- Repository `Auteomate/muscle-log`, created **private**; only Teo makes it public. Served at `https://auteomate.github.io/muscle-log/`, so Vite `base` is `/muscle-log/`. Home screen name: `Muscle log`.
- Workouts stay on the phone. The app makes no network request except for its own files. No analytics, web fonts or CDNs.
- First download under 4 MB in total, compressed. The panel and Flat appear before the 3D body has loaded.
- Weight is in kilograms, in steps of 0.5. Times are in seconds.
- Primary target: Chrome on Android at 393 × 851. It must stay usable at 360 × 620, and on iPhones and computers.
- Touch targets are at least 44 px, inputs use 16 px text or larger, and motion is off under `prefers-reduced-motion`.
- Text a person typed (names, notes) reaches the page through `textContent` only.
- Wording is plain English in sentence case.
- Colours, with the first value the faintest lit tint: main `#e8a6ac`→`#c4143a`, helped `#ecdcae`→`#e8a313`, main stretch `#a9bdf0`→`#1d4fd8`, also stretched `#d3c6ee`→`#9468d8`. Selected muscle `#0f9d4c` in every view, whether or not it was lit. Unlit muscle `#a5c0c5`, ground `#bcd3d6`, panel `#e6f0f1`, ink `#10282d`.
- Font: Familjen Grotesk (npm `@fontsource-variable/familjen-grotesk`), falling back to `system-ui`.

## Review Focus

1. **A damaged backup, or one from a newer version, is uploaded:** say so in one sentence and leave every saved workout untouched. (Task 5)
2. **The phone's back button is pressed while logging or with a muscle's suggestions open:** it goes back one step inside the app, and doesn't close it. (Tasks 7 and 9)
3. **Saving fails because storage is full or blocked:** the typed set stays on screen with "Not saved" and a **Try again** button. (Task 8)
4. **A weight is typed as `22,5`, or a set is saved with no reps:** the comma works as a decimal point, and the empty set isn't saved. (Task 8)
5. **The app is left open overnight:** on return, Past 7 days, "Yesterday" and the lighting use the new date. (Task 7)

## File Structure

| Path | Responsibility |
| --- | --- |
| `src/domain/types.ts` | All shared types |
| `src/domain/dates.ts` | Calendar days, the 3-hour rule, "3 days ago" |
| `src/domain/muscles.ts` | Region names, the 12 groups, Flat fallbacks |
| `src/domain/exercises.ts` | Exercise list, set types, search, added and corrected exercises |
| `src/domain/lighting.ts` | Which muscles light, how brightly, and the missed list |
| `src/domain/suggest.ts` | Exercises for a tapped muscle |
| `src/domain/logging.ts` | Last time, prefilled sets, input parsing, set summaries |
| `src/domain/backup.ts` | Making and checking backup files |
| `src/data/store.ts` | IndexedDB |
| `src/body/view.ts`, `flat.ts`, `glass.ts`, `gestures.ts` | The two looks and touch handling |
| `src/ui/app.ts`, `home.ts`, `muscle-sheet.ts`, `log.ts`, `picker.ts`, `exercise-form.ts`, `menu.ts`, `dialog.ts` | Screens |
| `src/data-gen/exercises.json`, `src/data-gen/flat-body.json`, `public/body3d.bin`, `public/body3d.json` | Generated and committed |
| `scripts/gen-exercises.mjs`, `scripts/gen-body3d.mjs`, `scripts/muscle-map-3d.json`, `scripts/common-exercises.json` | Generators and their inputs |
| `tests/unit/*.test.ts`, `tests/e2e/*.spec.ts` | Tests |

---

### Task 1: Project, types and dates

**Files:** Create `package.json`, `tsconfig.json`, `vite.config.ts`, `playwright.config.ts`, `index.html`, `src/main.ts`, `.gitignore`, `src/domain/types.ts`, `src/domain/dates.ts`. Test `tests/unit/dates.test.ts`.

**Interfaces — Produces:**

```ts
// types.ts
export type DayKey = string;                       // 'YYYY-MM-DD', the phone's local date
export type Kind = 'strength' | 'cardio' | 'stretch';
export type SetType = 'weight' | 'reps' | 'time';  // reps and time may also carry a weight
export interface SetEntry { weightKg?: number; reps?: number; seconds?: number; savedAt: number; live: boolean }
export interface Entry { id: string; exerciseId: string; name: string; type: SetType; sets: SetEntry[]; note: string }
export interface Workout { day: DayKey; entries: Entry[] }          // one per day; at most one Entry per exerciseId
export type Muscles = Record<string, number>;                       // region or group name -> 1 | 0.6 | 0.3
export interface Exercise { id: string; name: string; kind: Kind; equipment: string | null; muscles: Muscles; common?: true }
export interface Correction { exerciseId: string; muscles: Muscles }
// dates.ts
export function dayOf(ms: number): DayKey;
export function daysBetween(from: DayKey, to: DayKey): number;      // whole calendar days, negative if `to` is earlier
export function liveDay(now: number, lastLive: { savedAt: number; day: DayKey } | null): DayKey;
export function agoLabel(day: DayKey, today: DayKey): string;       // 'Today' | 'Yesterday' | '3 days ago'
export function longDate(day: DayKey): string;                      // 'Thursday 24 December'; adds the year if not this year
```

`Entry.name` is a copy taken when logging, so history still reads properly if an exercise is later unknown.

- [ ] **Step 1:** Create the project in a new local git repository on branch `first-version`, copy in `docs/` and `scripts/` from the starting files, and pin the versions under Tech Stack. Scripts: `dev`, `build` (`tsc --noEmit && vite build`), `test` (`vitest run`), `e2e` (`playwright test`). Playwright uses one project at 393 × 851 with touch, against `vite preview`.
- [ ] **Step 2: Write the failing tests** (run with `TZ=Asia/Singapore`, and once with `TZ=America/New_York` to cover clock changes)

```ts
const at = (s: string) => new Date(s).getTime();   // no zone suffix = local time
test('dayOf uses the local date', () => expect(dayOf(at('2026-12-25T00:10'))).toBe('2026-12-25'));
test('daysBetween ignores clock changes', () => expect(daysBetween('2026-03-07', '2026-03-09')).toBe(2));
test('a set within 3 hours stays with the workout past midnight', () =>
  expect(liveDay(at('2026-12-25T00:30'), { savedAt: at('2026-12-24T23:50'), day: '2026-12-24' })).toBe('2026-12-24'));
test('after more than 3 hours it is a new day', () =>
  expect(liveDay(at('2026-12-25T03:01'), { savedAt: at('2026-12-25T00:00'), day: '2026-12-24' })).toBe('2026-12-25'));
test('no earlier live set means today', () => expect(liveDay(at('2026-12-25T18:00'), null)).toBe('2026-12-25'));
test('labels', () => expect(['2026-12-25', '2026-12-24', '2026-12-22', '2026-12-26'].map(d => agoLabel(d, '2026-12-25')))
  .toEqual(['Today', 'Yesterday', '3 days ago', 'Today']));
```

- [ ] **Step 3:** Run `npm test`. Expected: FAIL, `dates.ts` has no exports.
- [ ] **Step 4:** Implement `dates.ts`. Parse a `DayKey` into year, month and day and compare with `Date.UTC`, never by dividing local timestamps.
- [ ] **Step 5:** Run `npm test && npm run build`. Expected: PASS, and `dist/` exists.
- [ ] **Step 6:** Commit: `set up project, types and calendar rules`.

### Task 2: Muscles and exercises

**Files:** Create `scripts/gen-exercises.mjs`, `src/data-gen/exercises.json`, `src/data-gen/flat-body.json`, `src/domain/muscles.ts`, `src/domain/exercises.ts`. Test `tests/unit/exercises.test.ts`.

**Interfaces — Produces:**

```ts
// muscles.ts
export type Region = string;
export const REGIONS: readonly Region[];                            // the 63 names that are keys of scripts/muscle-map-3d.json
export const GROUPS: readonly { name: string; regions: readonly Region[] }[];
export const FLAT_FALLBACK: Readonly<Record<Region, Region>>;
export function expand(muscles: Muscles): Map<Region, number>;      // group names become regions; the strongest wins
export function regionLabel(r: Region): string;                     // 'mid-chest' -> 'Middle chest'
// exercises.ts
export interface Catalog { get(id: string): Exercise | undefined; all(): Exercise[] }
export function makeCatalog(custom: Exercise[], corrections: Correction[]): Catalog;
export function defaultSetType(e: Exercise): SetType;
export function search(c: Catalog, query: string, opts: { stretchesOnly: boolean; recentIds: string[] }): Exercise[];
```

Values:

- `GROUPS`, in this order. **Chest:** upper-chest, mid-chest, pectoralis-minor. **Shoulders:** front-, side-, rear-deltoid. **Back:** latissimus-dorsi, teres-major, rhomboids, middle-trapezius, lower-trapezius. **Biceps:** biceps-long-head, biceps-short-head, brachialis. **Triceps:** triceps-long-, -lateral-, -medial-head. **Abs:** upper-abs, lower-abs, transversus-abdominis. **Obliques:** obliques. **Lower back:** erector-spinae, quadratus-lumborum. **Glutes:** gluteus-maximus, -medius, -minimus, deep-hip-rotators. **Quads:** rectus-femoris, vastus-lateralis, -medialis, -intermedius. **Hamstrings:** biceps-femoris, semitendinosus, semimembranosus. **Calves:** calf-medial-head, calf-lateral-head, soleus, popliteus, deep-calf.
- `FLAT_FALLBACK`: popliteus→soleus, transversus-abdominis→lower-abs, quadratus-lumborum→erector-spinae, gluteus-minimus→gluteus-medius, deep-hip-rotators→gluteus-maximus, vastus-intermedius→rectus-femoris, rhomboids→middle-trapezius, pectoralis-minor→mid-chest, levator-scapulae→upper-trapezius, supraspinatus→upper-trapezius, subscapularis→infraspinatus, intercostals→serratus-anterior.
- The generator reads `muscle-map` 1.2.2 (a dev dependency). Category `stretching` becomes kind `stretch`, `cardio` stays, and the rest become `strength`. It resolves every muscle name with the package's `find()`, dropping the two results that aren't regions (`chest`, `lower-back`), so the stored names are all regions.
- The generator sets `common: true` on the ids in `scripts/common-exercises.json`, and stops with an error if one isn't in the list.
- `regionLabel` uses the plain names in `LABEL` in `reference/mockup/app.js`. Any other region is its own name with a capital and spaces.
- `defaultSetType`: stretch and cardio → `time`. Also `time`: Plank, Isometric_Chest_Squeezes, Isometric_Neck_Exercise_-_Front_And_Back, Isometric_Neck_Exercise_-_Sides, Farmers_Walk, Rickshaw_Carry, Yoke_Walk. Equipment `body only` or none → `reps`. Everything else → `weight`.
- `search` ignores case, spaces and punctuation, and every typed word must appear in the name. Recent exercises come first in recency order, then names starting with the query, then A to Z.

- [ ] **Step 1: Write the failing tests**

```ts
const c = makeCatalog([], []);
test('list is complete', () => { expect(c.all()).toHaveLength(897); expect(c.all().filter(e => e.kind === 'stretch')).toHaveLength(121); });
test('every stored muscle is a known region', () => { for (const e of c.all()) for (const r of Object.keys(e.muscles)) expect(REGIONS).toContain(r); });
test('expand turns groups into regions, strongest wins', () => {
  const m = expand({ triceps: 0.6, 'triceps-long-head': 1 });
  expect([m.get('triceps-long-head'), m.get('triceps-medial-head')]).toEqual([1, 0.6]); });
test('every region shows on Flat, itself or by fallback', () => {
  for (const r of REGIONS) expect(FLAT_SHAPES.has(FLAT_FALLBACK[r] ?? r)).toBe(true); });   // FLAT_SHAPES: ids in flat-body.json
test('a fallback never crosses from one group to another', () => {
  const g = (r: string) => GROUPS.find(x => x.regions.includes(r))?.name;
  for (const [from, to] of Object.entries(FLAT_FALLBACK)) expect(g(to)).toBe(g(from)); });
test.each([['Dumbbell_Bench_Press', 'weight'], ['Pullups', 'reps'], ['Parallel_Bar_Dip', 'reps'], ['Plank', 'time'], ['Walking_Treadmill', 'time'], ['Hamstring_Stretch', 'time']])
  ('%s starts as %s', (id, t) => expect(defaultSetType(c.get(id)!)).toBe(t));
test('search is forgiving and puts recent first', () => {
  expect(search(c, 'pull ups', { stretchesOnly: false, recentIds: [] }).map(e => e.id)).toContain('Pullups');
  expect(search(c, 'bench', { stretchesOnly: false, recentIds: ['Machine_Bench_Press'] })[0].id).toBe('Machine_Bench_Press');
  expect(search(c, '', { stretchesOnly: true, recentIds: [] }).every(e => e.kind === 'stretch')).toBe(true); });
test('a correction replaces the muscles', () =>
  expect(makeCatalog([], [{ exerciseId: 'Pullups', muscles: { 'rear-deltoid': 1 } }]).get('Pullups')!.muscles).toEqual({ 'rear-deltoid': 1 }));
```

- [ ] **Step 2:** Run `npm test`. Expected: FAIL, modules missing.
- [ ] **Step 3:** Write and run the generator, then implement both modules. "Every typed word appears" compares against the name with punctuation and spaces removed, so `pull ups` finds `Pullups`.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit: `add muscle groups and exercise list`.

### Task 3: Lighting rules

**Files:** Create `src/domain/lighting.ts`. Test `tests/unit/lighting.test.ts`.

**Interfaces — Consumes:** Task 1 types and `daysBetween`; Task 2 `Catalog`, `expand`, `GROUPS`. **Produces:**

```ts
export type Mode = 'trained' | 'stretched';
export interface Light { part: 'main' | 'help'; level: number }     // 0 < level <= 1
export type Lights = Map<Region, Light>;
export function lightWeek(workouts: Workout[], today: DayKey, mode: Mode, c: Catalog): Lights;
export function lightWorkout(w: Workout, mode: Mode, c: Catalog): Lights;   // no fading
export function missedGroups(week: Lights): string[];                       // GROUPS order; groups with no 'main' region
export function shownStrength(l: Light): number;                            // 0.2 + 0.8 * level, so faint is still visible
```

Rules: freshness is `1 - age / 7`, for ages 0 to 6 (a future day counts as age 0). Strength 1 is `main`, otherwise `help`, and level is strength × freshness. `main` always beats `help`; within a part the highest level wins. Cardio is capped at strength 0.6, so it is always `help`. `trained` skips stretches and `stretched` uses only them. An entry with no sets, or an unknown exercise, lights nothing.

- [ ] **Step 1: Write the failing tests.** `w(day, ...ids)` builds a workout with one set per exercise; `today` is `2026-12-25`.

```ts
const week = (...ws: Workout[]) => lightWeek(ws, '2026-12-25', 'trained', c);
test('bench press today', () => { const l = week(w('2026-12-25', 'Dumbbell_Bench_Press'));
  expect(l.get('mid-chest')).toEqual({ part: 'main', level: 1 }); expect(l.get('triceps-long-head')).toEqual({ part: 'help', level: 0.6 }); });
test('fades evenly and is gone on day 7', () => {
  expect(week(w('2026-12-22', 'Dumbbell_Bench_Press')).get('mid-chest')!.level).toBeCloseTo(4 / 7);
  expect(week(w('2026-12-19', 'Dumbbell_Bench_Press')).get('mid-chest')!.level).toBeCloseTo(1 / 7);
  expect(week(w('2026-12-18', 'Dumbbell_Bench_Press')).size).toBe(0); });
test('old main work beats helping today', () =>
  expect(week(w('2026-12-19', 'Triceps_Pushdown'), w('2026-12-25', 'Dumbbell_Bench_Press')).get('triceps-long-head')!.part).toBe('main'));
test('cardio only helps', () => { const l = week(w('2026-12-25', 'Walking_Treadmill'));
  expect(l.get('rectus-femoris')).toEqual({ part: 'help', level: 0.6 }); expect(missedGroups(l)).toContain('Quads'); });
test('stretches never count as training', () => { const s = w('2026-12-25', 'Hamstring_Stretch');
  expect(week(s).size).toBe(0); expect(lightWeek([s], '2026-12-25', 'stretched', c).get('biceps-femoris')!.part).toBe('main'); });
test('a workout dated tomorrow counts as today', () => expect(week(w('2026-12-26', 'Pullups')).get('latissimus-dorsi')!.level).toBe(1));
test('missed list agrees with the body', () => expect(missedGroups(week(w('2026-12-25', 'Dumbbell_Bench_Press', 'Barbell_Squat'))))
  .toEqual(['Shoulders', 'Back', 'Biceps', 'Triceps', 'Abs', 'Obliques', 'Lower back', 'Hamstrings', 'Calves']));
test('no sets or unknown exercise lights nothing', () => expect(week({ day: '2026-12-25', entries: [entry('Pullups', []), entry('gone', [set])] }).size).toBe(0));
```

- [ ] **Step 2:** Run `npm test -- lighting`. Expected: FAIL.
- [ ] **Step 3:** Implement `lighting.ts`, with one shared merge function for both `light…` functions.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit: `add muscle lighting rules`.

### Task 4: Saving on the phone

**Files:** Create `src/data/store.ts`. Test `tests/unit/store.test.ts` (with `fake-indexeddb`).

**Interfaces — Produces:**

```ts
export interface Snapshot { workouts: Workout[]; custom: Exercise[]; corrections: Correction[] }
export interface Settings { look: 'glass' | 'flat'; lastBackupAt: number | null }   // defaults: 'glass', null
export interface Store {
  load(): Promise<Snapshot & { settings: Settings }>;               // workouts newest first
  putWorkout(w: Workout): Promise<void>;                            // deletes the day if it has no entries
  putCustom(e: Exercise): Promise<void>;
  putCorrection(c: Correction): Promise<void>;
  putSettings(s: Settings): Promise<void>;
  replaceAll(s: Snapshot): Promise<void>;                           // one transaction: all or nothing; keeps settings
}
export function openStore(): Promise<Store>;                        // database 'muscle-log', version 1
export function askToPersist(): Promise<boolean>;                   // navigator.storage.persist(), false if unsupported
```

Every write resolves only when its transaction has completed (`tx.done`), and rejects otherwise.

- [ ] **Step 1: Write the failing tests:** `saved workouts survive reopening`; `workouts load newest first`; `saving a day with no entries removes it`; `settings default to glass and no backup`; and `replaceAll that fails halfway keeps the old data`. For the last one, pass a snapshot whose second workout holds a function, which IndexedDB can't store. Assert that it rejects and `load()` returns the original workouts.
- [ ] **Step 2:** Run `npm test -- store`. Expected: FAIL.
- [ ] **Step 3:** Implement with `idb`: object stores `workouts` (key `day`), `custom` (key `id`), `corrections` (key `exerciseId`), `settings` (single key `app`).
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit: `save workouts on the phone`.

### Task 5: Backup files

**Files:** Create `src/domain/backup.ts`. Test `tests/unit/backup.test.ts`.

**Interfaces — Consumes:** `Snapshot`. **Produces:**

```ts
export function makeBackup(s: Snapshot, now: number): { filename: string; text: string };   // muscle-log-backup-2026-12-25.json
export type Parsed =
  | { ok: true; snapshot: Snapshot; summary: { workouts: number; from: DayKey | null; to: DayKey | null } }
  | { ok: false; message: string };
export function parseBackup(text: string): Parsed;                  // never throws
```

File shape: `{ "app": "muscle-log", "version": 1, "exportedAt": ISO string, "workouts", "custom", "corrections" }`. Messages, exactly: not JSON or cut short, `This file is damaged or incomplete.`; another app's file, `This isn't a Muscle log backup.`; a higher version, `This backup is from a newer version of the app. Update the app, then try again.` The parser checks every field in Task 1's types and refuses the whole file if any is wrong.

- [ ] **Step 1: Write the failing tests:** `restores exactly` (a snapshot with a custom exercise, a correction, a note containing emoji and `<b>`, and all three set types round-trips with `toEqual`); `cut-short file`; `other app's file`; `version 2 is refused`; `a set with reps "ten" is refused as damaged`; `an empty log has no date range`; and `reads the committed v1 sample` (`tests/fixtures/backup-v1.json`, which later versions must keep passing).
- [ ] **Step 2:** Run `npm test -- backup`. Expected: FAIL.
- [ ] **Step 3:** Implement `backup.ts` with hand-written checks, and no schema library.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit: `add backup files`.

### Task 6: Flat body and touch

**Files:** Create `src/body/view.ts`, `src/body/flat.ts`, `src/body/gestures.ts`. Test `tests/unit/gestures.test.ts`, `tests/unit/flat.test.ts` (jsdom).

**Interfaces — Consumes:** `Lights`, `shownStrength`, `FLAT_FALLBACK`, `flat-body.json`. **Produces:**

```ts
// view.ts
export interface Pt { x: number; y: number }                        // px from the centre of the body element, y down
export interface Size { w: number; h: number }
export interface Zoom { scale: number; x: number; y: number }       // scale 1 to 5, pan in px from the centre
export interface BodyView { el: HTMLElement; paint(l: Lights, m: Mode): void; setZoom(z: Zoom): void; resize(): void; destroy(): void;
  regionAt(p: Pt): Region | null; select(r: Region | null): void }  // select turns one muscle green (data-selected on Flat); null restores its colour
export const COLOURS: Record<Mode, { main: [string, string]; help: [string, string]; labels: [string, string] }>;
//   labels: trained 'Worked directly', 'Helped'; stretched 'Main stretch', 'Also stretched'
// flat.ts
export function flatLights(l: Lights): Lights;                      // applies FLAT_FALLBACK with the usual main-beats-help rule
export function createFlat(): BodyView;                             // each shape has data-region and data-part ('main' | 'help' | '')
// gestures.ts
export function pinch(start: Zoom, from: [Pt, Pt], to: [Pt, Pt], size: Size): Zoom;   // point under the fingers stays put
export function clampZoom(z: Zoom, size: Size): Zoom;               // |x| <= width / 2 * (scale - 1), same for y
export function attachGestures(el: HTMLElement, h: {
  getZoom(): Zoom; setZoom(z: Zoom): void; dragTurns(): boolean;    // true on Glass
  onTap(p: Pt): void; onTurn(dx: number): void; onSwipe(dir: 'older' | 'newer'): void }): () => void;
```

Behaviour is in `reference/mockup/app.js`: a double tap within 320 ms zooms to 2.5 at that point or back to 1; `onTap` fires for a single tap that moved less than 10 px, once those 320 ms have passed without a second one; a swipe is over 45 px and mostly sideways, and only counts on Flat at scale 1; swiping right goes to `older`.

- [ ] **Step 1: Write the failing tests**

```ts
test('pinch keeps the point under the fingers still', () => {
  const z = pinch({ scale: 1, x: 0, y: 0 }, [{ x: 40, y: -100 }, { x: 60, y: -100 }], [{ x: 30, y: -100 }, { x: 70, y: -100 }], { w: 393, h: 460 });
  expect(z.scale).toBe(2); expect(50 * z.scale + z.x).toBeCloseTo(50); expect(-100 * z.scale + z.y).toBeCloseTo(-100); });
test('zoom stays between 1 and 5 and the body stays in view', () =>
  expect(clampZoom({ scale: 9, x: 9999, y: 0 }, { w: 400, h: 400 })).toEqual({ scale: 5, x: 800, y: 0 }));
test('rhomboids light the middle trapezius on Flat', () =>
  expect(flatLights(new Map([['rhomboids', { part: 'main', level: 1 }]])).get('middle-trapezius')).toEqual({ part: 'main', level: 1 }));
test('paint marks both sides of the body', () => { const v = createFlat();
  v.paint(new Map([['mid-chest', { part: 'main', level: 1 }]]), 'trained');
  expect(v.el.querySelectorAll('[data-region="mid-chest"][data-part="main"]')).toHaveLength(2); });
```

Also test, with fake timers and dispatched pointer events: `one tap calls onTap once`; `a double tap zooms and never calls onTap`; `a drag or a pinch never calls onTap`.

- [ ] **Step 2:** Run `npm test -- gestures flat`. Expected: FAIL.
- [ ] **Step 3:** Implement. Points are measured from the centre of the element. Use pointer events with `touch-action: none` on the body only.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit: `add the flat body with zoom`.

### Task 7: Body screen and history

**Files:** Create `src/ui/app.ts`, `src/ui/home.ts`, `src/ui/dialog.ts`, `src/ui/styles.css`, `src/domain/logging.ts`; modify `src/main.ts`, `index.html`. Test `tests/e2e/home.spec.ts`, `tests/e2e/helpers.ts`.

**Interfaces — Consumes:** Tasks 1 to 6. **Produces:**

```ts
// app.ts
export interface App {
  readonly data: Snapshot & { settings: Settings }; readonly catalog: Catalog;
  today(): DayKey;
  saveWorkout(w: Workout): Promise<void>;                           // store first, then memory, then redraw; rejects if the store does
  saveCustom(e: Exercise): Promise<void>; saveCorrection(c: Correction): Promise<void>;
  saveSettings(s: Partial<Settings>): Promise<void>; replaceAll(s: Snapshot): Promise<void>;
  onChange(fn: () => void): () => void;
  open(screen: 'home' | { log: DayKey; exerciseId?: string }): void;
  pushLayer(close: () => void): () => void }                        // the phone's back button calls close; returns a function that closes it from the app
// dialog.ts
export function ask(o: { title: string; body: string; confirm: string }): Promise<boolean>;   // built on <dialog>
// helpers.ts (tests)
export async function seed(page: Page, s: Partial<Snapshot>): Promise<void>;                  // fills the database, then reloads
```

Screen contents and order come from the spec's "Body screen", "Session history" and "Stretches" sections, and layout from `reference/mockup/index.html`. The page heading is an `h1`. Set summaries follow the pattern `4 × 10, 22 kg` when every set matches, and otherwise list them: `10, 10, 9, 8 at 22 kg`; `12 at 20 kg, 10 at 22 kg`; `2 × 30 sec`. Put `summarise(e: Entry): string` in `src/domain/logging.ts` with those four strings as unit tests.

- [ ] **Step 1: Write the failing browser tests:**
  - `first use`: shows "Log your first workout and the muscles you use will light up here", with the left arrow disabled.
  - `past 7 days`: seed bench press today; "Not worked directly this week" omits Chest and lists Triceps; `mid-chest` has `data-part="main"` on Flat.
  - `history`: with three workouts, the left arrow and a right swipe on the panel each go back one session; the heading, "3 days ago" and exercises match; the left arrow is disabled on the oldest.
  - `stretched switch`: changes the legend, the list to "Not stretched this week", and the session order to stretches first. After a reload it is back on Trained.
  - `zoom`: changing session keeps the zoom, changing look resets it, and **Whole body** shows only while zoomed in.
  - `remembers the look`: choose Flat, reload, still Flat.
  - `left open overnight`: with Playwright's clock at 23:00, move to 08:00 next day and fire `visibilitychange`; "Today" becomes "Yesterday".
  - `typed text is never markup`: a custom exercise named `<img src=x onerror=alert(1)>` shows as those characters.
- [ ] **Step 2:** Run `npm run build && npm run e2e`. Expected: FAIL.
- [ ] **Step 3:** Implement the screens with Flat in both tabs for now; Task 11 adds Glass. `open` and `pushLayer` add one browser history entry each, and `popstate` undoes the newest. Recompute `today()` on `visibilitychange` and `focus`, and redraw if it changed.
- [ ] **Step 4:** Run `npm test && npm run build && npm run e2e`. Expected: PASS. Look at screenshots at 393 × 851 and 360 × 620 next to the mockup.
- [ ] **Step 5:** Commit: `add body screen and session history`.

### Task 8: Logging a workout

**Files:** Create `src/ui/log.ts`, `src/ui/picker.ts`; modify `src/domain/logging.ts`, `src/ui/app.ts`. Test `tests/unit/logging.test.ts`, `tests/e2e/log.spec.ts`.

**Interfaces — Consumes:** `App`, `search`, `defaultSetType`, `liveDay`, `lightWorkout`. **Produces:**

```ts
export function lastTime(ws: Workout[], exerciseId: string, before: DayKey): { day: DayKey; entry: Entry } | null;
export function nextSet(current: Entry | null, last: Entry | null): Partial<SetEntry>;   // copy the set before, else last time's first set, else {}
export function recentExerciseIds(ws: Workout[], limit: number): string[];               // most recent first, no repeats
export function lastLiveSet(ws: Workout[]): { savedAt: number; day: DayKey } | null;
export function parseNumber(text: string): number | null;                                // accepts '22,5'; null for blank, negative or not a number
export function checkSet(type: SetType, v: { weight: string; reps: string; seconds: string }): { ok: true; set: Omit<SetEntry, 'savedAt' | 'live'> } | { ok: false; message: string };
```

`checkSet`: `weight` needs weight and reps, `reps` needs reps, `time` needs seconds; reps and seconds are whole numbers of at least 1; weight is rounded to the nearest 0.5 and may be 0. Messages: `Enter the weight and reps.`, `Enter the reps.`, `Enter the time in seconds.`

- [ ] **Step 1: Write the failing unit tests:** `22,5 is 22.5`; `blank and -3 are refused`; `22.3 kg rounds to 22.5`; `a set with no reps is refused`; `weighted pull-up keeps its weight`; `the first set copies last time's first set`; `later sets copy the one before`; `lastTime ignores the day being edited and later days`; `lastLiveSet ignores sets added to an earlier day`.
- [ ] **Step 2: Write the failing browser tests:**
  - `log a set`: **Log a workout** opens the picker when today is empty; pick Dumbbell bench press, enter 22 and 10, save; the small body shows `mid-chest` as main; reload straight away and the set is still there.
  - `last time`: with bench press 3 days ago, shows "Last time, 3 days ago" and its sets, with set 1 already filled in.
  - `storage failure`: make the store's write reject; the typed values stay, "Not saved" and **Try again** show, and **Try again** works once writes succeed.
  - `forgotten workout`: change the date to an earlier day and save; today's workout is unchanged, and the next live set goes to today.
  - `edit and delete`: from history, tap an exercise, change a set, delete a set; deleting the exercise asks first; deleting the last one removes the session.
  - `stretches`: the filter shows only stretches, the set asks for seconds, and the set appears under **Stretches**.
  - `back button`: `page.goBack()` from the logging screen returns to the body screen with the saved set still there.
  - `switch type`: a plank can be switched from time to reps, and that choice is remembered next time.
- [ ] **Step 3:** Run both suites. Expected: FAIL.
- [ ] **Step 4:** Implement. The layout is the spec's logging sketch. Number fields use `inputmode="decimal"` or `"numeric"`, with − and + buttons (0.5 kg, 1 rep, 5 sec). A new entry's type is last time's type, else `defaultSetType`. `live` is true only when the day shown is the one `liveDay` gave. The day can't be set later than today. Notes save when the field loses focus and when the page is hidden. Call `askToPersist()` after the first set is saved.
- [ ] **Step 5:** Run `npm test && npm run build && npm run e2e`. Expected: PASS.
- [ ] **Step 6:** Commit: `add workout logging`.

### Task 9: Tap a muscle for exercises

**Files:** Create `src/domain/suggest.ts`, `src/ui/muscle-sheet.ts`; modify `src/ui/home.ts`. Test `tests/unit/suggest.test.ts`, `tests/e2e/suggest.spec.ts`.

**Interfaces — Consumes:** `Catalog`, `expand`, `regionLabel`, `Mode`, `recentExerciseIds`, `agoLabel`, `App`, `BodyView.regionAt` and `select`, `onTap`. **Produces:**

```ts
// suggest.ts
export function suggest(c: Catalog, r: Region, mode: Mode, recentIds: string[]): { main: Exercise[]; help: Exercise[] };
export function lastWorked(ws: Workout[], r: Region, mode: Mode, c: Catalog): DayKey | null;   // last day it was a main muscle
// muscle-sheet.ts
export function openMuscleSheet(app: App, o: { region: Region; mode: Mode; onClose(): void }): { show(r: Region): void; close(): void };
```

Rules: `trained` offers kind `strength` only and `stretched` offers kind `stretch` only, so cardio is never suggested. `main` holds every exercise with strength 1 for that region after `expand`. `help` stays empty unless `main` has fewer than 5, and then holds at most 8. Both are ordered by recently used first, then `common`, then A to Z.

- [ ] **Step 1: Write the failing unit tests**

```ts
const c = makeCatalog([], []); const ids = (l: Exercise[]) => l.map(e => e.id);
test('recent first, then well-known, then the rest', () => {
  const { main, help } = suggest(c, 'mid-chest', 'trained', ['Machine_Bench_Press']);
  expect(main[0].id).toBe('Machine_Bench_Press'); expect(help).toEqual([]);
  const rest = main.slice(1).map(e => !!e.common); expect(rest).toEqual([...rest].sort((a, b) => +b - +a)); });
test('a muscle nothing trains directly shows what helps', () => {
  const s = suggest(c, 'pectoralis-minor', 'trained', []); expect(s.main).toEqual([]); expect(s.help).toHaveLength(8); });
test('the stretched view offers only stretches', () => { const s = suggest(c, 'biceps-femoris', 'stretched', []);
  expect(ids(s.main)).toContain('Hamstring_Stretch'); expect(s.main.every(e => e.kind === 'stretch')).toBe(true); });
test('an added exercise saved with a group name is offered', () => {
  const mine: Exercise = { id: 'custom:1', name: 'Band press', kind: 'strength', equipment: null, muscles: { triceps: 1 } };
  expect(ids(suggest(makeCatalog([mine], []), 'triceps-long-head', 'trained', []).main)).toContain('custom:1'); });
test('last worked ignores days it only helped', () => expect(lastWorked(
  [w('2026-12-24', 'Dumbbell_Bench_Press'), w('2026-12-20', 'Triceps_Pushdown')], 'triceps-long-head', 'trained', c)).toBe('2026-12-20'));
```

- [ ] **Step 2: Write the failing browser tests** (on Flat):
  - `tap a muscle`: tapping the chest opens a sheet headed "Middle chest" with "Last worked directly 3 days ago" and bench press first, marked "3 days ago"; the muscle is green with a dark outline, on both sides of the body. Tapping the lats changes the sheet to "Lats". **Close** removes the sheet and brings back the muscle's red.
  - `start from a suggestion`: tapping one opens logging for **today** with that exercise ready, even when a past session was showing.
  - `stretched view`: the same tap lists stretches and says "Last stretched …" or "Not stretched yet".
  - `long lists`: 8 show at first, then **Show all 65** shows the rest.
  - `zoom still works`: a double tap zooms and opens nothing; with the sheet open the body can still be zoomed.
  - `back button`: `page.goBack()` closes the sheet and stays on the body screen.
  - `small phone`: at 360 × 620 the tapped chest and the sheet's heading are both visible.
- [ ] **Step 3:** Run `npm test -- suggest && npm run build && npm run e2e -- suggest`. Expected: FAIL.
- [ ] **Step 4:** Implement, with layout and wording from `reference/mockup/`. Headings are "Works it directly" and "Helps work it", or "Stretches for it" and "Also stretches it". Ignore taps on `iliotibial-band`, `achilles-tendon` and `intercostals`, which nothing in the list trains. If both lists are empty, say "No stretches in the list for this muscle." (or "No exercises …"). The logging screen's small body doesn't open the sheet.
- [ ] **Step 5:** Run `npm test && npm run build && npm run e2e`. Expected: PASS.
- [ ] **Step 6:** Commit: `suggest exercises for a tapped muscle`.

### Task 10: 3D body data

**Files:** Create `scripts/gen-body3d.mjs`, `public/body3d.bin`, `public/body3d.json`; use `scripts/muscle-map-3d.json`. Test `tests/unit/body3d.test.ts`.

**Interfaces — Produces:** `body3d.json`: `{ origin: [x, y, z], step: number, parts: { name: Region | 'skin' | 'bones', vertices: number, indices: number }[] }`. `body3d.bin`: for each part in order, `vertices × 3` little-endian uint16 positions (`metres = origin + value × step`), then `indices` uint16. Metres, +Y up, facing +Z, feet at 0.

- Source: `npm pack @authorod/svitylo-3d-anatomy-data@1.2.0`, unpacked in a git-ignored `.cache/` folder. It isn't a dependency, because it is 70 MB.
- **The source's trapezius names are swapped.** `ascending_part` is the upper part and `descending_part` the lower. `muscle-map-3d.json` already corrects this, so don't "fix" it.
- `rectus_abdominis_muscle` is one mesh: triangles centred above y = 1.05 m are `upper-abs`, the rest `lower-abs`.
- Skin is the `regions` system without `eyelashes`, `hairs_of_eyebrow`, `hairs_of_head` and `pubic_hairs`. Join all skin pieces into one mesh and merge points within 0.1 mm **before** simplifying, or the borders show as lines. Bones are the whole `skeletal` system.
- Simplify with `meshoptimizer`. The prototype's settings gave 148,000 triangles and 1.0 MB compressed. Split any part over 65,535 points.

- [ ] **Step 1: Write the failing tests:** `every region has a part, plus skin and bones`; `the .bin length matches the .json exactly`; `under 1.3 MB gzipped`; `upper trapezius is above lower trapezius`, and `upper abs above lower abs` (compare mean y); `lats are behind the chest` (mean z); `each region is on both sides` (points with x < -0.005 and x > 0.005); `the body is 1.6 to 1.85 m tall`.
- [ ] **Step 2:** Run `npm test -- body3d`. Expected: FAIL, files missing.
- [ ] **Step 3:** Write the script, starting from `reference/body3d-prototype.mjs`, and run `node scripts/gen-body3d.mjs`.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit: `add 3D body data`.

### Task 11: Glass body

**Files:** Create `src/body/glass.ts`; modify `src/ui/home.ts`, `src/ui/log.ts`. Test `tests/e2e/glass.spec.ts`.

**Interfaces — Consumes:** `BodyView`, Task 10 files, `COLOURS`, `shownStrength`. **Produces:** `export function createGlass(): Promise<BodyView & { turn(dx: number): void; showSide(s: 'front' | 'back'): void; side(): 'front' | 'back' }>`, which rejects if 3D can't start or the files can't load.

The shaders, colours, camera and draw order are in `reference/mockup/three-view.js`. `regionAt` casts a ray and takes the nearest muscle, ignoring skin and bones. `select` turns that muscle green at full strength and dims the rest to 30%. Draw only when something changed, with the pixel ratio capped at 2. Load `glass.ts` with a dynamic `import()` after the first paint. Until it is ready, the Glass tab shows Flat with "Loading the 3D body…". If it fails, or the 3D context is lost and doesn't come back, stay on Flat and show "This phone can't show the 3D body, so you're seeing Flat."

- [ ] **Step 1: Write the failing browser tests** (Chromium with software 3D):
  - `glass appears`: the canvas has non-background pixels, and a red pixel (r > 150, g < 90) after seeding bench press.
  - `turn`: a sideways drag changes the picture and not the session; **See the back** becomes **See the front**.
  - `tap in 3D`: tapping the chest opens "Middle chest" and gives green pixels (g > r + 40) where it was red, which turn red again on **Close**; after **See the back**, tapping the upper back at the same height doesn't.
  - `panel first`: with `body3d.bin` delayed by 3 seconds, the panel and Flat body are visible at once.
  - `no 3D`: with `getContext('webgl2')` returning null, the message shows and Flat works.
- [ ] **Step 2:** Run `npm run e2e -- glass`. Expected: FAIL.
- [ ] **Step 3:** Implement `glass.ts` and use it on the body screen and the logging screen.
- [ ] **Step 4:** Run `npm run build && npm run e2e`. Expected: PASS. Compare screenshots with the mockup, front and back, in both modes. No lines should show on the skin.
- [ ] **Step 5:** Commit: `add the glass body`.

### Task 12: Added exercises, corrections, menu and backup

**Files:** Create `src/ui/exercise-form.ts`, `src/ui/menu.ts`; modify `src/ui/picker.ts`, `src/ui/log.ts`, `src/ui/home.ts`. Test `tests/e2e/exercises.spec.ts`, `tests/e2e/backup.spec.ts`.

**Interfaces — Consumes:** `App`, `makeBackup`, `parseBackup`, `ask`, `regionLabel`. **Produces:** `openExerciseForm(app: App, o: { edit?: Exercise; name?: string }): Promise<Exercise | null>`; `openMenu(app: App): void`.

- The form has a name, a kind, and every region listed under its group with **Main**, **Helped** and **Not used**. Saving needs a name and at least one main muscle. A new exercise's id is `custom:` plus `crypto.randomUUID()`. Editing a built-in exercise's muscles saves a `Correction`; its name and kind can't be changed.
- The picker offers **Add "…"** below the results. The logging screen has **Correct muscles**.
- The menu has **Download backup** with "Last downloaded 25 December" or "Never downloaded", **Upload backup**, and **About**.
- Upload asks: title `Replace your workouts?`, body `This backup has 42 workouts, from 3 March 2026 to 25 December 2026. It will replace the 12 workouts on this phone.`, button `Replace`. With nothing on the phone it restores without asking. Afterwards it says `Restored 42 workouts.`
- About credits, exactly: `Muscle map: Humanome (humanome.co), from Z-Anatomy and BodyParts3D, CC BY-SA 4.0` and `3D body: "Z-Anatomy — The libre 3D atlas of anatomy", CC BY-SA 4.0, based on "BodyParts3D, © The Database Center for Life Science". Adapted for Svitylo 3D Anatomy Atlas, then simplified for this app.` Link the licence, and say that the exercise muscles were graded with the help of AI and are general guidance.

- [ ] **Step 1: Write the failing browser tests:** `add an exercise and log it`; `correcting muscles changes past workouts' lighting`; `download then upload on an empty phone gives the same history`; `upload asks before replacing, and Cancel changes nothing`; `a damaged file shows its message and changes nothing`; `last download date shows`; `credits are shown`.
- [ ] **Step 2:** Run `npm run e2e -- exercises backup`. Expected: FAIL.
- [ ] **Step 3:** Implement. Download through a temporary object URL link, and set `lastBackupAt` only after it is clicked.
- [ ] **Step 4:** Run `npm run build && npm run e2e`. Expected: PASS.
- [ ] **Step 5:** Commit: `add own exercises, corrections and backup`.

### Task 13: Home screen, offline and release

**Files:** Modify `vite.config.ts`, `src/main.ts`; create `public/icons/` (192, 512 and 512 maskable PNG: the Glass body's chest and shoulders in red on `#bcd3d6`), `scripts/check-size.mjs`, `.github/workflows/release.yml`, `README.md`, `LICENSE-ARTWORK.md`. Test `tests/e2e/offline.spec.ts`.

- [ ] **Step 1: Write the failing browser tests:** `works offline` (load, wait for the service worker, go offline, reload: Glass and the picker work, and a set saves); `makes no outside requests` (record every request during logging: all are same-origin); `a new version waits` (with a changed service worker, the open page doesn't reload).
- [ ] **Step 2:** Run `npm run build && npm run e2e -- offline`. Expected: FAIL.
- [ ] **Step 3:** Configure `vite-plugin-pwa` with `registerType: 'prompt'` and never call its update function, so a new version takes over only once the app has been closed. Precache `js,css,html,json,bin,png,woff2`, with `maximumFileSizeToCacheInBytes` at 3 MB. Manifest: name and short name `Muscle log`, `display: 'standalone'`, `start_url` and `scope` `/muscle-log/`, theme and background `#bcd3d6`.
- [ ] **Step 4:** `check-size.mjs` adds up the gzipped size of every precached file and fails at 4,000,000 bytes or more.
- [ ] **Step 5:** `release.yml`: on every push run unit tests, build, the size check and browser tests. On `main`, and only if they pass, publish `dist/` with GitHub's Pages actions.
- [ ] **Step 6:** Run `npm test && npm run build && node scripts/check-size.mjs && npm run e2e`. Expected: all PASS.
- [ ] **Step 7:** Commit: `make it installable and set up releases`.
- [ ] **Step 8:** Create the private repository with `gh api user/repos -f name=muscle-log -F private=true`, attach it to the session, push `first-version`, and check that the workflow passes.
- [ ] **Step 9:** Ask Teo to make the repository public. Then turn on Pages (`gh api -X POST repos/Auteomate/muscle-log/pages -f build_type=workflow`), merge to `main`, and open the live address to check that it loads.
- [ ] **Step 10:** Ask Teo to add it to the home screen, log a set, close the app and reopen it in flight mode.
