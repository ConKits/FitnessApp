# Dev log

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
