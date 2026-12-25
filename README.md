# Muscle log

A workout log that opens on a see-through human body and lights up the muscles you used.

- Log sets, stretches and cardio, starting from what you did last time.
- See the past 7, 14 or 28 days at a glance, with the muscle groups you haven't worked.
- Step back through earlier sessions, each with the muscles it used.
- Tap a muscle to see exercises for it.
- Switch between a Flat body and a 3D Glass one, and zoom in on either.

It works in the browser at https://auteomate.github.io/muscle-log/. On Android, open that in Chrome and choose **Add to Home screen**. After the first visit it works without a connection.

Workouts are saved only on the phone. Nothing is sent anywhere, so download a backup from the menu now and then.

## Working on it

Needs Node 22.12 or newer, and Google Chrome for the browser tests.

```sh
npm ci
npm run dev        # http://localhost:5173/muscle-log/
npm test           # rules and storage
npm run build
node scripts/check-size.mjs
npm run e2e        # browser tests, against the build
```

| Folder | What it holds |
| --- | --- |
| `src/domain` | The rules: dates, muscles, exercises, lighting, suggestions, backup. No browser code. |
| `src/data` | Saving to the phone |
| `src/body` | The Flat and Glass bodies |
| `src/ui` | The screens |
| `scripts` | Builds the exercise list, 3D body and icons, which are committed |

Every push is tested. A push to `main` that passes is published to GitHub Pages. An open app keeps its version until it is closed.

The design and the plan are in [`docs/superpowers`](docs/superpowers).

## Credits

The code is under the MIT licence in [LICENSE](LICENSE). The body artwork is under CC BY-SA 4.0. See [LICENSE-ARTWORK.md](LICENSE-ARTWORK.md). The muscles each exercise works were graded with the help of AI, and are general guidance.
