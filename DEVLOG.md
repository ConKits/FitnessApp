# Dev log

## 2026-12-07 — v1.6.2

- Fixed: "Import backup" did nothing on phones. Returning from the file picker starts a cloud sync,
  which re-rendered Settings and replaced the file input before its change event arrived. The file
  input now lives outside the page, so the import always runs.
- Sync: a change made while a sync is running now triggers one more sync right after, so imports are
  uploaded straight away.

## 2026-12-07 — v1.6.1

- Import: the confirmation now says how many workouts were imported and which app version did it;
  the file picker also accepts files the phone labels as plain text; the same file can be picked twice.
- Layout: extra bottom space and scroll padding so buttons never sit under the bottom tab bar.

## 2026-12-07 — v1.6.0

- Skills: L-sit, handstand and muscle-up, each with unlock requirements checked automatically from
  your logged best sets (a few are ticked by hand), and a progression ladder. A skill step is suggested
  after hitting the target in 3 sessions. New "Skill prep" exercises (support hold, hanging knee raises,
  plank, wall plank, false-grip hang) and a "Skills practice" routine.
- "Last time" box on every exercise during a workout, plus last session's number under each set.
- Hold timer (⏱) for static exercises: counts up, shows the target, logs the seconds.
- Screen stays awake during a workout (where the browser supports it). The rest timer no longer vibrates.
- Effort rating (Easy / Good / Hard / Failed) and a note per exercise. Hard or failed sessions don't
  trigger a level-up suggestion. Shown in history and the exercise log.
- Weekly plan (Routines tab) with today's workout and this week's progress on the Workout tab.
- Supersets: ⛓ links an exercise with the next one, in a routine or during a workout; no rest timer between them.
- Deload suggestion after 6+ weeks without a lighter week, or when most recent exercises felt hard.
- End-of-workout summary: time, exercises, sets, reps and hold time, warm-up/cool-down, and records broken.
- Existing data is migrated in place; exercises or routines you delete are not re-added.

## 2026-12-07 — v1.5.3

- Fixed: importing a backup while signed in could be undone by cloud sync. A workout that had once been
  deleted (or wiped by "Erase all data") stayed deleted, even when it was imported again.
  - Deleted workouts are now remembered with the time of deletion; a workout saved or imported later wins.
  - Import now adds the file's workouts to the ones already on the device (instead of replacing them),
    syncs straight away, and opens History.

## 2026-12-07 — v1.5.2

- Updates now reach phones reliably: the service worker skips the browser's HTTP cache, files carry a
  version query, and the page reloads once when a new version takes over.
- Settings shows the app version and an "Update app" button that clears the offline cache and reloads.

## 2026-12-07 — v1.5.1

- Fixed: sync showed "Unexpected end of JSON input" because the cloud answers saves with an empty body.

## 2026-12-07 — v1.5.0

- Cloud sync with Supabase (Settings → Cloud sync): sign in with email and password, data syncs
  across devices a few seconds after each change and whenever the app is opened.
  - Offline first: the device copy is the working copy; the cloud holds one JSON document per user.
  - Merge: workouts are combined from all devices by id (deleted ones stay deleted); library,
    routines and settings come from the most recently edited copy. The in-progress workout stays on its device.
  - First sign-in uploads the data already on the device.
  - Table and row level security policies: `supabase/setup.sql`.
- Backup reminder on the Workout tab when cloud sync is off and the last export is over a week old.
- Service worker no longer caches cross-origin (cloud) requests.

## 2026-12-07 — v1.4.0

- Warm-up and cool-down sections on the workout screen, before and after the main exercises.
  Tick items off as you go; they are not logged as sets and stay out of the progress stats.
  The saved workout records how many were done.
- Starter warm-ups and cool-downs for Push, Pull and Leg day, with Calixpert videos where one exists
  and a YouTube search otherwise. Edit, reorder, add or remove them in the routine editor.
- Fixed: the YouTube search icon squeezed the exercise name on the workout screen.

## 2026-12-07 — v1.3.0

- "How to" videos: each exercise has a video link, and each progression level can have its own.
  ▶ How to button on the exercise page and ▶ in the workout view open the video (YouTube app on phones).
  Without a link, the button searches YouTube for that level instead.
- ▶ badge in the exercise library for exercises with a video. 🔗 on each level sets or removes its link.
- Starter links: Calixpert shorts matched by title for 11 exercises. They are only filled in where
  no link was saved yet, so your own links are never replaced.

## 2026-12-07 — v1.2.0

- New Progress tab with a time range filter (4 weeks, 3 months, all time).
  - Overview: workouts, weekly streak, average workout time, total reps.
  - Workouts per week (bar chart), training-days calendar heatmap,
    weekly reps split by Push / Pull / Legs (stacked bars), recent level-ups.
  - Per exercise: total reps and best set per workout with level-change markers,
    personal records per level, and a data table.
- Charts show details on hover (desktop) or tap (phone).
- Exercise page links to its full progress charts.

## 2026-12-07 — v1.1.0

- Live workout timer at the top of the workout screen.
- Per-exercise timer: runs from the end of the previous ticked set (or the workout start) until the
  last set of the exercise is ticked. Saved with the workout and shown in history.
- − / + buttons on each set to adjust reps from the planned value.
- Larger rest timer panel; the extra-time button now adds 30 s instead of 15 s.

## 2026-12-07 — v1.0.2

- Reorder exercises by dragging the ⠿ handle, in the routine editor and during a workout.
  Workouts started from a routine follow its saved order.

## 2026-12-07 — v1.0.1

- Targets now read reps first, then sets (for example "10 reps × 3 sets") in the exercise editor,
  routine editor, exercise list, workout screen and level-up suggestions.

## 2026-12-07 — v1.0.0 (first draft)

- Built the app as a no-build static PWA (HTML, CSS, plain JavaScript); data in localStorage.
- Exercise library: Push, Pull, Legs, Skills (placeholder). Bodyweight only: pull-up bar, rings, floor.
  - Push: ring dips, push-ups, pelican curls, ring tricep extensions, pike push-ups
  - Pull: pull-ups, chin-ups, ring rows, ring bicep curls, ring face pulls
  - Legs: squats, split squats, Nordic curls, glute bridges, calf raises
- Progressions start at intermediate level. Baselines: full pull-up 3 × 3, full ring dip 3 × 10.
- Routines (Push day, Pull day, Leg day), workout logging with level per exercise, rest timer,
  level-up suggestions, per-exercise progress chart, history, backup/restore.
- Tested in headless Chrome at phone size: start routine, log sets, add exercise, finish,
  level-up suggestion, exercise and routine pages. No console errors.
