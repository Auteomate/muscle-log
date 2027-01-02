# Muscle-map workout app design

Dec 25, 2026 · @Teo

## What it is and why

This is a workout log for Teo’s own phone that opens on a see-through human body. Recording an exercise lights up the muscles it used.

Teo trains without a fixed plan and wants to hit all the important muscles anyway. Two things get in the way: forgetting exactly what the last session was, and not seeing which muscles have been missed. The body answers the second, and the session history answers the first.

Items marked **(my call)** are Claude’s choices, not Teo’s. Everything else is what Teo asked for or agreed to. The look and gestures are in the [body screen mockup](https://claude.ai/artifact/6UYifcwKdiTUg3DKjGF5M6), which is throwaway code with sample workouts.

## Goals and limits

**It works if** Teo can open the app in the gym and see within a few seconds what was done last session and which muscles are due.

**In the first version**

- The body screen, with the Glass and Flat looks, and zoom on both

- Logging a workout, with the body lighting up as each exercise is recorded

- Tapping a muscle to see exercises that work it

- Going back through past sessions, one at a time, and downloading or uploading a backup of them

**Not in the first version**

- A time-lapse of weeks of training (Teo wants this later)

- Playing back one session exercise by exercise (Teo doesn’t need it)

- Accounts, syncing between devices, training plans, reminders or sharing (my call)

- Automatic backups: the backup is a file Teo downloads by hand, so anything logged after the last download is lost if the phone is lost or the app’s data is cleared

**It fails if** saved workouts disappear during normal use, if logging a set is slower than typing it into a notes app, or if the body suggests a muscle was trained when it only helped a little.

## The screens

### Body screen

The app opens here, on **Past 7 days**. The body fills the top of the screen, and a panel sits below it.

- **Glass:** a 3D see-through body with a faint skeleton. One finger turns it, a pinch zooms, and a button turns it from front to back. When zoomed in, dragging up or down moves along the body.

- **Flat:** front and back side by side in the same colours. A pinch zooms, and one finger moves the picture when zoomed in.

- **On both:** a double tap zooms in or back out, and a **Whole body** button appears while zoomed in. Changing session keeps the zoom. Changing look resets it (my call).

- **Switching:** Glass and Flat are tabs at the top. The app opens on Flat the first time, then remembers the last one used.

- **Panel on Past 7 days:** lists the important muscles not worked directly this week, then the **Log a workout** button.

- **First use:** the body is unlit, and the panel says “Log your first workout and the muscles you use will light up here” (my call).

### Tap a muscle

Teo asked for this: tapping a muscle suggests exercises available in the app. It works on both Glass and Flat. The details are my call.

- **What opens:** a sheet over the panel with the muscle’s name, when it was last worked directly, and the exercises that work it directly. The body stays in view with that muscle in green, as Teo asked, so tapping another one switches to it. Closing the sheet brings its usual colour back.

- **Order:** exercises Teo has logged most recently come first, each showing how long ago. Well-known ones come next, then the rest from A to Z. The first 8 show, with a button for all of them.

- **Small muscles:** if fewer than five exercises work a muscle directly, the sheet also lists some that help work it.

- **Picking one** opens it in today’s workout, ready to log, even when a past session is showing.

- **On the Stretched view** it suggests stretches instead.

- **Zoom:** a double tap still zooms, so the sheet waits about a third of a second to be sure it was a single tap. Zooming in first makes small muscles easier to hit.

- **Back:** the phone’s back button closes the sheet, not the app.

### Session history

Swiping the panel right, or tapping the left arrow, goes back one session at a time from Past 7 days. On Flat, swiping the body does the same when it isn’t zoomed in.

Each session shows its date, how long ago it was, and every exercise with its sets, reps and weights. The body lights up for that session alone, in the same red and amber, with no fading. History goes back to the first workout.

Tapping a session’s exercise opens it for editing or deleting. Deleting asks first (my call).

### Logging a workout

Teo hasn’t seen this screen yet, so all of it is my call. The body stays visible in a smaller form at the top, so each recorded exercise visibly lights its muscles.

+--------------------------------+  
\| Today Done \|  
\| \[ body, lighting up \] \|  
\|--------------------------------\|  
\| Dumbbell bench press \|  
\| Last time, 3 days ago: \|  
\| 10, 10, 9, 8 at 22 kg \|  
\| \|  
\| Set 1 22 kg x 10 done \|  
\| Set 2 22 kg x 10 save \|  
\| Note: \_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_ \|  
\|--------------------------------\|  
\| + Add another exercise \|  
+--------------------------------+

1.  **Log a workout** opens today’s workout. With nothing logged yet, it goes straight to picking an exercise.

2.  The exercise picker is a search box over the built-in list, with recently used exercises first.

3.  Picking an exercise shows what was done last time. The first set is filled in from last time, and each later set copies the one before.

4.  Saving a set stores it at once and lights the muscles. There is no separate step to save the workout, so closing the app mid-session loses nothing.

5.  **Done** returns to the body screen.

- **What a set records:** weight and reps, or a time for holds and cardio. Bodyweight moves start with reps alone, and weight can be added for moves like a weighted pull-up. Each exercise starts with a sensible type, and Teo can switch it. Weight is in kilograms, rounded to the nearest 0.05 so that 1.25 kg plates are exact. The − and + buttons change it by 0.5.

- **Notes:** each exercise in a workout can have a short free-text note.

- **One workout a day:** everything logged on a date belongs to that date’s workout. When logging live, a set saved within 3 hours of the last one stays with that workout, even past midnight.

- **Forgotten workouts:** changing the date at the top opens that earlier day’s workout. It never moves sets that are already saved, and the 3-hour rule doesn’t apply to it.

- **Missing exercises:** Teo can add one by naming it and choosing its main and helping muscles from a list.

### Stretches

Stretches share one log with everything else, so a gym visit stays in one place. Teo tried the switch described below and approved it.

- **Finding them:** they are in the same exercise search, with a filter that shows only stretches.

- **Logging them:** each set is a time in seconds, starting from last time’s.

- **In history:** they sit under their own **Stretches** heading in that day’s workout, below the exercises. On the Stretched view they come first.

- **On the body:** a **Trained / Stretched** switch in the panel changes what lights up. A stretch’s main muscle shows in blue and any others in purple, on their own view. The switch works on past sessions too, and the app opens on Trained.

- **In the list:** on Stretched, the panel lists the important muscles not stretched this week.

### Backup

Teo asked for download and upload buttons. They sit in a small menu on the body screen, next to About. The details are my call.

- **Download backup** saves everything in one dated file: workouts, notes, added exercises and corrected muscles.

- **Upload backup** checks the file first, then says how many workouts it holds and its date range. If the phone already has workouts, it asks before replacing them. A file it can’t read changes nothing.

- **When it was last done:** the menu shows the date of the last download.

- **Later versions** of the app can still read older backup files.

## How muscles light up

Colour shows the part a muscle played, and brightness shows how recently. Red means it was worked directly. Amber means it only helped. Using two colours is my call: with one, a muscle that helped today looks the same as one trained hard three days ago.

| Part an exercise plays | Colour | Brightness on the day | Example: bench press                 |
|------------------------|--------|-----------------------|--------------------------------------|
| Main muscle            | Red    | 100%                  | Mid chest                            |
| Helping muscle         | Amber  | 60%                   | Triceps, front shoulder, upper chest |
| Lightly used           | Amber  | 30%                   | None                                 |

- **Fading:** brightness drops evenly each day and reaches unlit on the seventh day after the workout. Days are calendar days on the phone. After trying the app, Teo asked for a choice of 7, 14 or 28 days in the menu. It starts at 7, and the first page and its missed list cover the same number of days.

- **Several workouts:** red beats amber, so a muscle worked directly in the past 7 days is always red. Within a colour, the brightest one counts. They are not added together.

- **Still readable:** the faintest lit muscle must look different from an unlit one, so each colour starts at a visible tint.

- **Number of sets doesn’t matter:** one saved set lights a muscle as much as five (my call). It keeps the colour easy to read.

- **Stretches:** these light only the Stretched view, in blue and purple, and never count as training. The strengths and the 7-day fade work the same way there, and a stretch’s main muscle takes its group off the “not stretched” list.

- **Cardio:** this only ever counts as helping, so a warm-up on the treadmill turns the quads amber but doesn’t take them off the list below (my call).

**Not worked directly this week** lists any group below with no red muscle, so the list and the body always agree. One red muscle is enough to take its group off the list. The 12 groups are my call:

| Upper body                 | Middle     | Lower body |
|----------------------------|------------|------------|
| Chest                      | Abs        | Glutes     |
| Shoulders                  | Obliques   | Quads      |
| Back (lats and upper back) | Lower back | Hamstrings |
| Biceps                     |            | Calves     |
| Triceps                    |            |            |

## Approaches

Teo chose a web app added to the phone’s home screen, with the code public on GitHub.

| Approach                         | Good                                                                                                           | Trade-off                                                                |
|----------------------------------|----------------------------------------------------------------------------------------------------------------|--------------------------------------------------------------------------|
| **Home screen web app (chosen)** | Opens full screen, works without signal after the first visit, updates itself, and storage is better protected | Slightly more to build than a plain website                              |
| Plain website                    | Quickest to build                                                                                              | Needs a signal, and saved workouts are less protected                    |
| Android app                      | Sturdiest storage                                                                                              | Each update is installed by hand, and it can’t be hosted on GitHub Pages |

For the body, Teo picked Glass and Flat over an X-ray look. Fixed pictures of the body would load faster, but they can’t be turned by finger.

## How it’s built

### Decided with Teo

- A web app hosted on GitHub Pages from a public repository, which [free GitHub plans require](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site)

- Workouts stored only on the phone and never sent anywhere

- Used mainly on an Android phone

### My calls

- **Code:** TypeScript, built with Vite, with no interface framework. The 3D body uses three.js.

- **Storage:** the browser’s built-in database (IndexedDB). The app asks for [persistent storage](https://web.dev/articles/persistent-storage), which Chrome grants more readily to installed apps. If a save fails, the app says so and keeps what was typed.

- **Offline:** the app, both bodies and the exercise list are stored on the phone after the first visit. A new version loads the next time the app opens, never in the middle of logging.

- **Speed:** the first download stays under 4 MB. The panel and Flat appear before the 3D body has loaded. If a phone can’t show 3D, the app uses Flat and says why.

- **Repository:** muscle-log on the Auteomate account, served at auteomate.github.io/muscle-log. The home screen name is “Muscle log”. Both can change before the first release. Claude can create the repository only as private, so Teo switches it to public before the first release.

- **Tests:** automatic checks on the lighting rules, the 7-day list, dates, saving, and a backup that restores exactly, plus a phone-size browser check of logging, history and tapping a muscle. A release goes out only when they pass.

### Artwork and exercise data

Everything comes from free, openly licensed sources that were downloaded and checked for this design.

| Part                              | Source                                                  | Licence      |
|-----------------------------------|---------------------------------------------------------|--------------|
| Flat body                         | npm muscle-map 1.2.2, 50 named muscles                  | CC BY-SA 4.0 |
| 897 exercises with muscles graded | npm muscle-map 1.2.2                                    | MIT          |
| 3D muscles, skin and skeleton     | npm @authorod/svitylo-3d-anatomy-data 1.2.0 (Z-Anatomy) | CC BY-SA 4.0 |

- **Same muscles in both looks:** each 3D muscle is matched to a Flat muscle name, so an exercise lights the same places in both. A few deep muscles have no shape on Flat, such as the rhomboids between the shoulder blades. For those, Flat lights the nearest muscle it does show.

- **One 3D body:** the muscles, skin and skeleton all come from Z-Anatomy, so they fit each other. The mockup now uses this body too. It came to about 1 MB to download.

- **Credits:** an About page carries the credit lines each licence asks for. Changed artwork stays under its own licence, and the app’s code is separate.

- **Accuracy:** the exercise grading was made with the help of AI and is general guidance. Teo can correct an exercise’s muscles in the app, and the correction applies to past workouts too.

## Left to the builder

- File layout, database structure, and how the 3D files are shrunk and packed

- Exact colours, type and spacing, starting from the mockup

- How the body shrinks when logging opens, and the shape of the number controls

- Wording of small messages, in plain English

- Behaviour on iPhones and computers, as long as the app stays usable there
