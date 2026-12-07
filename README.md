# FitNotes

A personal workout log for bodyweight and rings training. It runs in the browser, works offline,
and can be installed on a phone's home screen. Everything is stored on the device (no account).

## What v1 does

- **Exercise library** in four categories: Push, Pull, Legs and Skills (Skills is empty for now).
  Each exercise has a ladder of progressions from easier to harder. The ladders start at an
  intermediate level (for example full pull-ups at 3 × 3 and full ring dips at 3 × 10).
- **Routines**: Push day, Pull day and Leg day to start with. Rename them, add or remove exercises,
  reorder them and change reps × sets.
- **Workouts**: start from a routine, then adapt it on the fly: pick the level you are doing,
  add/remove sets, add, swap or reorder exercises. Tick a set to log it (an empty box logs the
  planned number). A rest timer starts after each set.
- **Progress**: when you hit the target at your current level, the app suggests moving up a level.
  Each exercise page shows a chart of your best set per session and the full log.
- **Warm-up and cool-down** per routine, ticked off during the workout.
- **How-to videos**: a video link per exercise and per level, opened with ▶ from the exercise page or during a workout.
- **Progress** tab: weekly overview, calendar, category balance, level-ups and per-exercise charts.
- **History** of every workout, and a JSON **backup/restore** in Settings.

## Run it

- On a computer: open `index.html` in a browser.
- On a phone: host the folder on any static host (for example GitHub Pages), open the address
  in the phone's browser and choose "Add to Home Screen" / "Install app".

Data is saved per browser and per device. Use Settings → Export backup to move it.

## Files

| Path | What it is |
| --- | --- |
| `index.html` | Page shell |
| `js/data.js` | Starter exercise library and routines (edit this to change the defaults) |
| `js/app.js` | The app |
| `css/styles.css` | Styles |
| `sw.js`, `manifest.webmanifest`, `icons/` | Offline support and install as an app |
| `DEVLOG.md` | Log of changes |

## Planned

- Skills category content (handstand, L-sit and more)
- Exercise explanations and movement GIFs
- Bodyweight and calorie tracking
- Sync between devices
# FitnessApp
