/* FitNotes v1 — workout logging for bodyweight / rings training.
   All data lives in this device's localStorage. No accounts, works offline. */
(function () {
  'use strict';

  const STORE_KEY = 'fitnotes.v1';
  const APP_VERSION = '1.6.2'; // keep in step with sw.js and the ?v= in index.html
  const $app = document.getElementById('app');
  const $sheet = document.getElementById('sheet');
  const $timer = document.getElementById('timer');

  // ---------- helpers ----------
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const fmtDate = (ts) => new Date(ts).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  const fmtShort = (ts) => new Date(ts).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  const unit = (exr) => (exr && exr.type === 'hold' ? 's' : '');
  const fmtDur = (ms) => { const t = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = t % 60;
    return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(sec).padStart(2, '0'); };
  const unitWord = (exr) => (exr && exr.type === 'hold' ? 'seconds' : 'reps');
  // Targets are shown reps first, then sets: "10 reps × 3 sets"
  const fmtTarget = (t, exr) => `${t.reps}${exr && exr.type === 'hold' ? 's' : ' reps'} × ${t.sets} sets`;

  // ---------- state ----------
  function seed() {
    const exercises = clone(SEED_EXERCISES);
    const byId = Object.fromEntries(exercises.map((e) => [e.id, e]));
    const routines = SEED_ROUTINES.map((r) => ({
      id: r.id, name: r.name,
      items: r.items.map((id) => ({ exerciseId: id, sets: byId[id].target.sets, reps: byId[id].target.reps })),
    }));
    const st = { version: 1, updatedAt: 0, exercises, routines, workouts: [], deletedWorkouts: {}, active: null, settings: { restSeconds: 90 } };
    applySeedSkills(st);
    applySeedVideos(st);
    applySeedPrep(st);
    return st;
  }

  // Skills (v1.6): add the skill exercises and the Skills practice routine to existing data,
  // unless the user deleted them on purpose.
  function applySeedSkills(st) {
    if (typeof SEED_SKILL_EXERCISES === 'undefined') return;
    const gone = new Set(st.deletedExercises || []);
    const have = new Set(st.exercises.map((e) => e.id));
    for (const e of SEED_SKILL_EXERCISES) {
      if (!have.has(e.id) && !gone.has(e.id)) st.exercises.push(clone(e));
      const cur = st.exercises.find((x) => x.id === e.id);
      if (cur && e.skill) cur.skill = true;
    }
    const goneR = new Set(st.deletedRoutines || []);
    if (!st.routines.some((r) => r.id === SEED_SKILL_ROUTINE.id) && !goneR.has(SEED_SKILL_ROUTINE.id)) {
      const byId = Object.fromEntries(st.exercises.map((e) => [e.id, e]));
      st.routines.push({ id: SEED_SKILL_ROUTINE.id, name: SEED_SKILL_ROUTINE.name,
        items: SEED_SKILL_ROUTINE.items.filter((id) => byId[id]).map((id) => ({ exerciseId: id, sets: byId[id].target.sets, reps: byId[id].target.reps })),
        warmup: [{ name: 'Wrist circles and rocks', amount: '1 min' }, { name: 'Arm circles', amount: '30 s each direction' }, { name: 'Scapula push-ups', amount: '10 reps', video: 'https://www.youtube.com/shorts/PvES5E9IKpo' }],
        cooldown: [{ name: 'Wrist flexor stretch', amount: '30 s' }, { name: 'Wall shoulder flexion stretch', amount: '45 s', video: 'https://www.youtube.com/shorts/ID6vGtBX2SU' }] });
    }
    st.settings = st.settings || {};
    st.skillChecks = st.skillChecks || {};
  }

  // Starter warm-up / cool-down for the starter routines; only where a routine has none defined yet.
  function applySeedPrep(st) {
    for (const r of st.routines) {
      const seedP = typeof SEED_PREP !== 'undefined' ? SEED_PREP[r.id] : null;
      if (r.warmup === undefined) r.warmup = seedP ? clone(seedP.warmup) : [];
      if (r.cooldown === undefined) r.cooldown = seedP ? clone(seedP.cooldown) : [];
    }
  }

  // Fill in starter "how to" links only where nothing was set yet (an empty string counts as set).
  function applySeedVideos(st) {
    if (typeof SEED_VIDEOS === 'undefined') return;
    for (const e of st.exercises) {
      const v = SEED_VIDEOS[e.id];
      e.levelVideos = e.levelVideos || {};
      if (!v) continue;
      if (e.video === undefined) e.video = v.video || '';
      for (const [name, url] of Object.entries(v.levels || {})) {
        if (e.levels.includes(name) && e.levelVideos[name] === undefined) e.levelVideos[name] = url;
      }
    }
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        const s = JSON.parse(raw);
        s.settings = Object.assign({ restSeconds: 90 }, s.settings);
        applySeedSkills(s);
        applySeedVideos(s);
        applySeedPrep(s);
        return s;
      }
    } catch (e) { console.error('Could not read saved data', e); }
    return seed();
  }

  let state = load();
  const tombsOf = (st) => (window.FitSync ? FitSync.tombs(st) : (Array.isArray(st.deletedWorkouts) ? Object.fromEntries(st.deletedWorkouts.map((id) => [id, 1])) : { ...(st.deletedWorkouts || {}) }));
  const persist = () => localStorage.setItem(STORE_KEY, JSON.stringify(state));
  // Every user change goes through save(): stamps the edit time and queues a cloud sync.
  const save = () => { state.updatedAt = Date.now(); persist(); if (window.FitSync) FitSync.changed(); };
  persist();

  const exById = (id) => state.exercises.find((e) => e.id === id);
  const routineById = (id) => state.routines.find((r) => r.id === id);

  // Video for an exercise at a level: the level's own link, else the exercise link, else a YouTube search.
  function videoFor(e, levelIndex) {
    const lvl = e.levels[levelIndex ?? e.level];
    const own = (e.levelVideos && e.levelVideos[lvl]) || e.video;
    if (own) return { url: own, found: true };
    return { url: 'https://www.youtube.com/results?search_query=' + encodeURIComponent(`${lvl || e.name} calisthenics how to`), found: false };
  }
  const isUrl = (u) => /^https?:\/\/\S+$/i.test(u);
  function videoBtn(e, levelIndex, cls = 'btn small') {
    const v = videoFor(e, levelIndex);
    return `<a class="${cls} vid ${v.found ? '' : 'yt-search'}" href="${esc(v.url)}" target="_blank" rel="noopener">${v.found ? '▶ How to' : '🔍 Search on YouTube'}</a>`;
  }

  // Last logged entry for an exercise (optionally excluding a workout id)
  function lastEntry(exerciseId) {
    for (let i = state.workouts.length - 1; i >= 0; i--) {
      const w = state.workouts[i];
      const e = w.entries.find((x) => x.exerciseId === exerciseId);
      if (e) return { workout: w, entry: e };
    }
    return null;
  }

  // Last session of an exercise at a given level (falls back to any level).
  function lastEntryAt(exerciseId, levelIndex) {
    for (let i = state.workouts.length - 1; i >= 0; i--) {
      const e = state.workouts[i].entries.find((x) => x.exerciseId === exerciseId && x.levelIndex === levelIndex && x.sets.length);
      if (e) return { workout: state.workouts[i], entry: e };
    }
    return lastEntry(exerciseId);
  }
  // Best single set for an exercise at minLevel or harder (optionally excluding one workout)
  function bestSet(exerciseId, minLevel = 0, exactLevel = null, excludeWorkoutId = null) {
    let best = 0;
    for (const w of state.workouts) {
      if (w.id === excludeWorkoutId) continue;
      for (const e of w.entries) {
        if (e.exerciseId !== exerciseId) continue;
        if (exactLevel != null ? e.levelIndex !== exactLevel : e.levelIndex < minLevel) continue;
        for (const st of e.sets) best = Math.max(best, Number(st.value) || 0);
      }
    }
    return best;
  }

  // ---------- skills ----------
  function skillReqs(e) {
    const list = (typeof SKILL_PREREQS !== 'undefined' && SKILL_PREREQS[e.id]) || [];
    return list.map((r) => {
      if (r.manual) return { ...r, done: !!(state.skillChecks || {})[`${e.id}:${r.id}`], have: null };
      const have = bestSet(r.ex, r.minLevel || 0);
      return { ...r, have, done: have >= r.min, unit: exById(r.ex) && exById(r.ex).type === 'hold' ? 's' : '' };
    });
  }
  function skillUnlocked(e) { const r = skillReqs(e); return r.every((x) => x.done); }

  function historyFor(exerciseId) {
    const out = [];
    for (const w of state.workouts) {
      for (const e of w.entries) if (e.exerciseId === exerciseId && e.sets.length) out.push({ workout: w, entry: e });
    }
    return out;
  }

  // ---------- routing ----------
  function route() {
    const parts = location.hash.replace(/^#\/?/, '').split('/');
    return { name: parts[0] || 'workout', id: parts[1] ? decodeURIComponent(parts[1]) : null };
  }
  const go = (h) => { location.hash = h; };
  window.addEventListener('hashchange', render);

  // ---------- rendering ----------
  function header(title, opts = {}) {
    return `<header class="top">
      ${opts.back ? `<a class="icon-btn" href="${opts.back}" aria-label="Back">‹</a>` : '<span class="brand">FitNotes</span>'}
      <h1>${esc(title)}</h1>
      ${opts.right || '<a class="icon-btn" href="#/settings" aria-label="Settings">⚙</a>'}
    </header>`;
  }

  function tabs(active) {
    const t = [['workout', 'Workout', '▶'], ['routines', 'Routines', '☰'], ['exercises', 'Exercises', '◆'], ['progress', 'Progress', '↗'], ['history', 'History', '◷']];
    return `<nav class="tabs">${t.map(([id, label, ic]) =>
      `<a href="#/${id}" class="${active === id ? 'on' : ''}"><span>${ic}</span>${label}</a>`).join('')}</nav>`;
  }

  function render() {
    const r = route();
    let html = '';
    let tab = r.name;
    switch (r.name) {
      case 'routines': html = viewRoutines(); break;
      case 'routine': html = viewRoutine(r.id); tab = 'routines'; break;
      case 'exercises': html = viewExercises(r.id); break;
      case 'exercise': html = viewExercise(r.id); tab = 'exercises'; break;
      case 'progress': html = viewProgress(r.id); break;
      case 'history': html = viewHistory(); break;
      case 'session': html = viewSession(r.id); tab = 'history'; break;
      case 'settings': html = viewSettings(); tab = ''; break;
      default: html = state.active ? viewActive() : viewStart(); tab = 'workout';
    }
    $app.innerHTML = html + tabs(tab);
    updateWakeLock();
    window.scrollTo(0, r.name === route.lastName ? window.scrollY : 0);
    route.lastName = r.name;
  }

  // ---------- keep the screen awake during a workout ----------
  let wakeLock = null;
  async function updateWakeLock() {
    const want = !!state.active && document.visibilityState === 'visible';
    try {
      if (want && !wakeLock && 'wakeLock' in navigator) {
        wakeLock = await navigator.wakeLock.request('screen');
        wakeLock.addEventListener('release', () => { wakeLock = null; });
      } else if (!want && wakeLock) {
        const l = wakeLock; wakeLock = null; await l.release();
      }
    } catch (e) { wakeLock = null; /* not supported or refused: ignore */ }
  }
  document.addEventListener('visibilitychange', updateWakeLock);

  // ---------- weekly plan & deload ----------
  const DAYS = [1, 2, 3, 4, 5, 6, 0]; // Mon..Sun as JS getDay numbers
  const DAY_NAMES = { 0: 'Sun', 1: 'Mon', 2: 'Tue', 3: 'Wed', 4: 'Thu', 5: 'Fri', 6: 'Sat' };
  const dayStart = (ts) => { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const weekStartTs = (ts) => { const d = new Date(dayStart(ts)); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getTime(); };
  const plan = () => (state.settings.plan = state.settings.plan || {});

  function weekStrip() {
    const p = plan();
    const ws = weekStartTs(Date.now()), today = new Date().getDay();
    const doneDays = new Set(state.workouts.filter((w) => w.date >= ws).map((w) => new Date(w.date).getDay()));
    if (!Object.values(p).some(Boolean)) {
      return `<a class="plan-empty" href="#/routines">📅 Set up a weekly plan (for example Mon Push, Wed Pull, Fri Legs) ›</a>`;
    }
    const r = routineById(p[today]);
    const todayDone = doneDays.has(today);
    return `${r ? `<div class="today ${todayDone ? 'done' : ''}">
        <div><span class="muted small">Today · ${DAY_NAMES[today]}</span><b>${esc(r.name)}</b>
        <span class="small muted">${todayDone ? '✓ Done today. Nice work.' : r.items.map((i) => esc(exById(i.exerciseId)?.name || '')).join(' · ')}</span></div>
        ${todayDone ? '' : `<button class="btn primary" data-act="start" data-id="${r.id}">Start</button>`}
      </div>` : `<div class="today rest"><div><span class="muted small">Today · ${DAY_NAMES[today]}</span><b>Rest day</b>
        <span class="small muted">Recovery is part of the plan. Mobility or a walk is plenty.</span></div></div>`}
      <div class="week">${DAYS.map((d) => {
        const rr = routineById(p[d]);
        const past = DAYS.indexOf(d) < DAYS.indexOf(today);
        const cls = doneDays.has(d) ? 'ok' : rr && past ? 'miss' : d === today ? 'now' : '';
        return `<div class="wd ${cls}"><span>${DAY_NAMES[d]}</span><b>${doneDays.has(d) ? '✓' : rr ? esc(shortName(rr.name)) : '·'}</b></div>`;
      }).join('')}</div>`;
  }
  const shortName = (n) => n.replace(/\s*day$/i, '').replace(/practice/i, '').trim().slice(0, 6);

  // Suggest a lighter week after a long hard block, or when many sets felt hard.
  function deloadAdvice() {
    const snooze = state.settings.deloadSnooze || 0;
    if (Date.now() - snooze < 14 * 86400000) return '';
    const week = 7 * 86400000, thisWeek = weekStartTs(Date.now());
    const vol = (from, to) => state.workouts.filter((w) => w.date >= from && w.date < to)
      .reduce((n, w) => n + w.entries.reduce((m, e) => m + e.sets.length, 0), 0);
    // consecutive completed weeks with training, before this week
    const weeks = [];
    for (let k = 1; k <= 12; k++) { const v = vol(thisWeek - k * week, thisWeek - (k - 1) * week); if (!v) break; weeks.push(v); }
    let reason = '';
    if (weeks.length >= 6) {
      const avg = weeks.reduce((a, b) => a + b, 0) / weeks.length;
      if (weeks.every((v) => v >= 0.6 * avg)) reason = `You've trained ${weeks.length} weeks in a row without a lighter week.`;
    }
    const recent = state.workouts.filter((w) => w.date >= Date.now() - 14 * 86400000).flatMap((w) => w.entries.filter((e) => e.effort));
    const hard = recent.filter((e) => e.effort === 'hard' || e.effort === 'fail').length;
    if (!reason && recent.length >= 6 && hard / recent.length >= 0.5) reason = `${hard} of your last ${recent.length} rated exercises felt hard or failed.`;
    if (!reason) return '';
    return `<div class="reminder deload"><b>Time for a deload week?</b>
      <p class="small">${reason} For one week, keep the same exercises but do about half the sets, at a level that feels easy. You'll come back stronger.</p>
      <div class="row gap"><button class="btn small" data-act="deload-snooze">Got it</button></div></div>`;
  }

  // ---------- Workout: start ----------
  // Safety net when cloud sync is off: nudge to export a backup every 7 days.
  function backupReminder() {
    if (window.FitSync && FitSync.signedIn) return '';
    if (!state.workouts.length) return '';
    const week = 7 * 86400000, now = Date.now();
    if (now - (state.settings.lastExport || 0) < week || now - (state.settings.backupSnooze || 0) < week) return '';
    return `<div class="reminder"><b>Back up your workouts</b>
      <p class="small">${state.settings.lastExport ? 'Your last backup was more than a week ago.' : "You haven't made a backup yet."} Your data lives only on this device. Turn on cloud sync in Settings, or export a backup file.</p>
      <div class="row gap"><button class="btn small primary" data-act="export">Export backup</button>
      <a class="btn small" href="#/settings">Cloud sync</a>
      <button class="btn small" data-act="backup-snooze">Later</button></div></div>`;
  }

  function viewStart() {
    const last = state.workouts[state.workouts.length - 1];
    return header('Workout') + `<main>
      ${backupReminder()}
      ${weekStrip()}
      ${deloadAdvice()}
      <p class="muted">Pick a routine to start. You can add, remove or swap exercises during the workout.</p>
      <div class="cards">
        ${state.routines.map((r) => `
          <button class="card start" data-act="start" data-id="${r.id}">
            <strong>${esc(r.name)}</strong>
            <span class="muted">${r.items.map((i) => esc(exById(i.exerciseId)?.name || '?')).join(' · ')}</span>
          </button>`).join('')}
        <button class="card start ghost" data-act="start" data-id="">
          <strong>Empty workout</strong><span class="muted">Add exercises as you go</span>
        </button>
      </div>
      ${last ? `<h2>Last workout</h2>
        <a class="card" href="#/session/${last.id}"><strong>${esc(last.name)}</strong>
        <span class="muted">${fmtDate(last.date)} · ${last.entries.length} exercises · ${last.entries.reduce((a, e) => a + e.sets.length, 0)} sets</span></a>` : ''}
    </main>`;
  }

  function newEntry(exerciseId, target) {
    const e = exById(exerciseId);
    const tgt = target || clone(e.target);
    const prev = lastEntry(exerciseId);
    // Start at current level; plan reps from last time at that level, else target
    let plan = Array(tgt.sets).fill(tgt.reps);
    if (prev && prev.entry.levelIndex === e.level && prev.entry.sets.length) {
      plan = Array(Math.max(tgt.sets, prev.entry.sets.length)).fill(0).map((_, i) => prev.entry.sets[i]?.value ?? tgt.reps);
    }
    return {
      id: uid(), exerciseId, levelIndex: e.level, target: tgt,
      sets: plan.map((p) => ({ plan: p, value: null, done: false })),
    };
  }

  function startWorkout(routineId) {
    const r = routineById(routineId);
    state.active = {
      id: uid(), routineId: r ? r.id : null, name: r ? r.name : 'Workout', start: Date.now(), notes: '',
      warmup: r ? (r.warmup || []).map((x) => ({ ...x, done: false })) : [],
      cooldown: r ? (r.cooldown || []).map((x) => ({ ...x, done: false })) : [],
      entries: r ? r.items.filter((i) => exById(i.exerciseId)).map((i) => Object.assign(newEntry(i.exerciseId, { sets: i.sets, reps: i.reps }), { linkNext: !!i.linkNext })) : [],
    };
    save(); go('#/workout'); render();
  }

  // ---------- Workout: active ----------
  function viewActive() {
    const a = state.active;
    return header(a.name, { right: `<button class="btn small primary" data-act="finish">Finish</button>` }) + `<main>
      <div class="elapsed"><span class="muted">Workout time</span><b data-since="${a.start}">${fmtDur(Date.now() - a.start)}</b>
        <span class="muted small">started ${new Date(a.start).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span></div>
      ${prepCard('warmup', a.warmup)}
      <h2>Main workout</h2>
      <div data-list="workout">${a.entries.map((en, i) => entryCard(en, i)).join('')}</div>
      ${a.entries.length > 1 ? '<p class="small muted">Drag ⠿ to change the order.</p>' : ''}
      <button class="btn block" data-act="add-entry">+ Add exercise</button>
      ${prepCard('cooldown', a.cooldown)}
      <label class="field"><span>Notes</span><textarea data-act="notes" rows="2" placeholder="How did it feel?">${esc(a.notes)}</textarea></label>
      <div class="row gap">
        <button class="btn danger" data-act="discard">Discard workout</button>
        <button class="btn primary grow" data-act="finish">Finish workout</button>
      </div>
    </main>`;
  }

  const PREP_TITLE = { warmup: 'Warm-up', cooldown: 'Cool-down' };
  const prepVideo = (x) => x.video || 'https://www.youtube.com/results?search_query=' + encodeURIComponent(`${x.name} how to`);
  function prepCard(kind, list) {
    list = list || [];
    const done = list.filter((x) => x.done).length;
    const open = !list.length || done < list.length;
    return `<details class="prep ${kind}" ${open ? 'open' : ''}>
      <summary><b>${PREP_TITLE[kind]}</b><span class="muted small">${list.length ? `${done}/${list.length} done` : 'empty'}</span></summary>
      ${list.map((x, k) => `<div class="prep-row ${x.done ? 'done' : ''}">
        <button class="tick sm" data-act="prep-tick" data-kind="${kind}" data-k="${k}" aria-label="Mark done">✓</button>
        <div class="grow"><div>${esc(x.name)}</div><div class="small muted">${esc(x.amount || '')}</div></div>
        <a class="icon-btn vid-ic ${x.video ? '' : 'yt-search'}" href="${esc(prepVideo(x))}" target="_blank" rel="noopener" aria-label="How to video">${x.video ? '▶' : '🔍'}</a>
      </div>`).join('')}
      ${list.length ? '' : '<p class="small muted">No exercises here. Add some in the routine editor.</p>'}
    </details>`;
  }

  function entryCard(en, i) {
    const e = exById(en.exerciseId);
    if (!e) return '';
    const prev = lastEntryAt(en.exerciseId, en.levelIndex);
    const u = unit(e);
    const sameLvl = prev && prev.entry.levelIndex === en.levelIndex;
    const a = state.active;
    const linkedPrev = i > 0 && a.entries[i - 1] && a.entries[i - 1].linkNext;
    const isLast = i === a.entries.length - 1;
    const hold = e.type === 'hold';
    return `<section class="entry ${en.linkNext ? 'linked' : ''} ${linkedPrev ? 'linked-prev' : ''}" data-i="${i}" data-row="${i}">
      ${en.linkNext || linkedPrev ? `<div class="ss-tag">⛓ Superset${en.linkNext ? ' · no rest before the next exercise' : ' · rest after this one'}</div>` : ''}
      <div class="entry-head">
        <span class="drag" data-drag aria-label="Drag to reorder">⠿</span>
        <a href="#/exercise/${e.id}" class="ex-name grow">${esc(e.name)}</a>
        ${entryClock(en)}
        <div class="row">
          <button class="icon-btn" data-act="move-entry" data-dir="-1" data-i="${i}" aria-label="Move up">↑</button>
          <button class="icon-btn" data-act="move-entry" data-dir="1" data-i="${i}" aria-label="Move down">↓</button>
          <a class="icon-btn vid-ic ${videoFor(e, en.levelIndex).found ? '' : 'yt-search'}" href="${esc(videoFor(e, en.levelIndex).url)}" target="_blank" rel="noopener" aria-label="How to video">${videoFor(e, en.levelIndex).found ? '▶' : '🔍'}</a>
          <button class="icon-btn" data-act="swap-entry" data-i="${i}" aria-label="Swap exercise">⇄</button>
          <button class="icon-btn" data-act="remove-entry" data-i="${i}" aria-label="Remove">✕</button>
        </div>
      </div>
      <label class="level">Level
        <select data-act="level" data-i="${i}">
          ${e.levels.map((l, li) => `<option value="${li}" ${li === en.levelIndex ? 'selected' : ''}>${li + 1}. ${esc(l)}${li === e.level ? ' (current)' : ''}</option>`).join('')}
        </select>
      </label>
      <p class="small muted">Target ${fmtTarget(en.target, e)}</p>
      ${prev ? `<div class="lasttime ${sameLvl ? '' : 'other'}"><span>Last time · ${fmtShort(prev.workout.date)}${sameLvl ? '' : ` · ${esc(prev.entry.levelName)}`}</span>
        <b>${prev.entry.sets.map((s) => s.value + u).join(' · ')}</b>${prev.entry.effort ? ` <span class="eff-${prev.entry.effort}">${EFFORT[prev.entry.effort]}</span>` : ''}</div>`
        : '<div class="lasttime none"><span>First time at this exercise</span></div>'}
      <div class="sets">
        ${en.sets.map((s, si) => `
          <div class="set ${s.done ? 'done' : ''}">
            <span class="set-n">${si + 1}</span>
            <div class="stepper">
              <button data-act="step" data-dir="-1" data-i="${i}" data-s="${si}" aria-label="One less">−</button>
              <input type="number" inputmode="numeric" min="0" data-act="set-val" data-i="${i}" data-s="${si}"
                value="${s.value ?? ''}" placeholder="${s.plan}" aria-label="Set ${si + 1} ${unitWord(e)}">
              <button data-act="step" data-dir="1" data-i="${i}" data-s="${si}" aria-label="One more">+</button>
            </div>
            <span class="unit">${unit(e) || 'reps'}${sameLvl && prev.entry.sets[si] ? `<small>last ${prev.entry.sets[si].value}${u}</small>` : ''}</span>
            ${hold ? `<button class="tick hold" data-act="hold" data-i="${i}" data-s="${si}" aria-label="Start hold timer">⏱</button>` : ''}
            <button class="tick" data-act="tick" data-i="${i}" data-s="${si}" aria-label="Mark set done">✓</button>
            <button class="icon-btn rm" data-act="remove-set" data-i="${i}" data-s="${si}" aria-label="Remove set">✕</button>
          </div>`).join('')}
      </div>
      <div class="entry-foot">
        <button class="btn small" data-act="add-set" data-i="${i}">+ Set</button>
        <button class="btn small ${en.note || en.showNote ? 'on' : ''}" data-act="toggle-note" data-i="${i}">📝 Note</button>
        ${isLast ? '' : `<button class="btn small ${en.linkNext ? 'on' : ''}" data-act="link-next" data-i="${i}">⛓ ${en.linkNext ? 'Unlink' : 'Superset with next'}</button>`}
      </div>
      <div class="effort"><span class="small muted">How did it feel?</span>
        ${Object.entries(EFFORT).map(([k, v]) => `<button class="chip eff-${k} ${en.effort === k ? 'on' : ''}" data-act="effort" data-i="${i}" data-v="${k}">${v}</button>`).join('')}</div>
      ${en.note || en.showNote ? `<textarea class="entry-note" data-act="entry-note" data-i="${i}" rows="2" placeholder="Note for this exercise (grip, form, pain…)">${esc(en.note || '')}</textarea>` : ''}
    </section>`;
  }

  const EFFORT = { easy: '😌 Easy', good: '🙂 Good', hard: '😤 Hard', fail: '❌ Failed' };

  // Exercise time runs from the end of the previous set you ticked (or the workout start)
  // until the last set of this exercise is ticked.
  function entryClock(en) {
    if (!en.startedAt) return '';
    const allDone = en.sets.length && en.sets.every((s) => s.done);
    if (allDone && en.endedAt) return `<span class="ex-clock done" title="Time on this exercise">⏱ ${fmtDur(en.endedAt - en.startedAt)}</span>`;
    return `<span class="ex-clock" title="Time on this exercise">⏱ <span data-since="${en.startedAt}">${fmtDur(Date.now() - en.startedAt)}</span></span>`;
  }

  const hitTarget = (en) => en.sets.length >= en.target.sets && en.sets.slice(0, en.target.sets).every((s) => s.value >= en.target.reps);

  // Records broken in a just-finished workout, compared with everything logged before it.
  function recordsIn(workout) {
    const out = [];
    for (const en of workout.entries) {
      const before = state.workouts.some((w) => w.id !== workout.id && w.entries.some((x) => x.exerciseId === en.exerciseId && x.levelIndex === en.levelIndex && x.sets.length));
      const best = Math.max(...en.sets.map((x) => x.value));
      const u = en.type === 'hold' ? ' s' : ' reps';
      if (!before) { out.push(`First session at "${en.levelName}" (${en.name})`); continue; }
      const prevBest = bestSet(en.exerciseId, 0, en.levelIndex, workout.id);
      if (best > prevBest) out.push(`${en.name}: best set ${best}${u} at "${en.levelName}" (was ${prevBest})`);
    }
    return out;
  }

  function finishWorkout() {
    const a = state.active;
    const entries = a.entries.map((en) => {
      const e = exById(en.exerciseId);
      const sets = en.sets.filter((s) => s.done && s.value != null && s.value !== '').map((s) => ({ value: Number(s.value) }));
      const durationSec = en.startedAt && en.endedAt ? Math.round((en.endedAt - en.startedAt) / 1000) : null;
      const out = { exerciseId: en.exerciseId, name: e.name, type: e.type, levelIndex: en.levelIndex, levelName: e.levels[en.levelIndex], target: en.target, sets, durationSec };
      if (en.effort) out.effort = en.effort;
      if (en.note && en.note.trim()) out.note = en.note.trim();
      return out;
    }).filter((en) => en.sets.length);

    if (!entries.length) {
      if (!confirm('No sets are ticked as done. Discard this workout?')) return;
      state.active = null; save(); render(); return;
    }

    // Level-up suggestions
    const suggestions = [];
    for (const en of entries) {
      const e = exById(en.exerciseId);
      if (en.levelIndex > e.level) {
        suggestions.push({ exerciseId: e.id, to: en.levelIndex, text: `You trained ${e.name} at "${en.levelName}". Make that your current level?` });
      } else if (en.levelIndex === e.level && hitTarget(en) && e.level < e.levels.length - 1) {
        const next = e.levels[e.level + 1];
        if (en.effort === 'hard' || en.effort === 'fail') continue; // hit the numbers but it was a grind: repeat first
        if (e.skill) {
          // Skills move up only after hitting the target in 3 sessions at this level
          const prevHits = historyFor(e.id).filter((h) => h.entry.levelIndex === e.level && hitTarget(h.entry)).length;
          if (prevHits + 1 < 3) continue;
          suggestions.push({ exerciseId: e.id, to: e.level + 1, text: `3 sessions at target on ${e.name}. Unlock the next step: "${next}"?` });
        } else {
          suggestions.push({ exerciseId: e.id, to: e.level + 1, text: `You hit ${fmtTarget(en.target, e)} on ${e.name}${en.effort === 'easy' ? ' and it felt easy' : ''}. Move up to "${next}"?` });
        }
      }
    }

    const workout = { id: a.id, touchedAt: Date.now(), routineId: a.routineId, name: a.name, date: a.start, end: Date.now(), notes: a.notes, entries,
      warmupDone: (a.warmup || []).filter((x) => x.done).length, warmupTotal: (a.warmup || []).length,
      cooldownDone: (a.cooldown || []).filter((x) => x.done).length, cooldownTotal: (a.cooldown || []).length };
    state.workouts.push(workout);
    const routine = routineById(a.routineId);
    const changed = routine && JSON.stringify(routine.items.map((i) => i.exerciseId)) !== JSON.stringify(a.entries.map((e) => e.exerciseId));
    state.active = null;
    save();
    stopTimer();
    showFinishSheet(workout, suggestions, changed ? routine : null, a);
  }

  function showFinishSheet(workout, suggestions, routine, active) {
    const totalSets = workout.entries.reduce((n, e) => n + e.sets.length, 0);
    const reps = workout.entries.filter((e) => e.type !== 'hold').reduce((n, e) => n + e.sets.reduce((m, x) => m + x.value, 0), 0);
    const holdS = workout.entries.filter((e) => e.type === 'hold').reduce((n, e) => n + e.sets.reduce((m, x) => m + x.value, 0), 0);
    const recs = recordsIn(workout);
    const eff = workout.entries.filter((e) => e.effort);
    openSheet(`<h2>Workout saved 💪</h2>
      <p class="muted">${esc(workout.name)} · ${fmtDate(workout.date)}</p>
      <div class="stat-row four">
        <div class="stat"><b>${fmtDur(workout.end - workout.date)}</b><span>time</span></div>
        <div class="stat"><b>${workout.entries.length}</b><span>exercises</span></div>
        <div class="stat"><b>${totalSets}</b><span>sets</span></div>
        <div class="stat"><b>${reps}</b><span>reps${holdS ? ` · ${holdS}s hold` : ''}</span></div>
      </div>
      ${workout.warmupTotal || workout.cooldownTotal ? `<p class="small muted">Warm-up ${workout.warmupDone}/${workout.warmupTotal} · Cool-down ${workout.cooldownDone}/${workout.cooldownTotal}${eff.length ? ` · felt hard: ${eff.filter((e) => e.effort === 'hard' || e.effort === 'fail').length}/${eff.length}` : ''}</p>` : ''}
      ${recs.length ? `<div class="records"><b>🏆 Records</b><ul>${recs.map((r) => `<li>${esc(r)}</li>`).join('')}</ul></div>` : ''}
      ${suggestions.map((s, k) => `<div class="suggest"><p>${esc(s.text)}</p>
        <button class="btn small primary" data-act="apply-level" data-id="${s.exerciseId}" data-to="${s.to}" data-k="${k}">Yes, level up</button></div>`).join('')}
      ${routine ? `<div class="suggest"><p>You changed the exercises in this workout. Save them to the "${esc(routine.name)}" routine?</p>
        <button class="btn small" data-act="update-routine" data-id="${routine.id}">Update routine</button></div>` : ''}
      <button class="btn block primary" data-act="close-sheet">Done</button>`);
    finishSheetActive = active;
    go('#/session/' + workout.id);
  }
  let finishSheetActive = null;

  // ---------- Routines ----------
  function planEditor() {
    const p = plan();
    return `<h2>Weekly plan</h2>
      <div class="plan-grid">${DAYS.map((d) => `<label><span>${DAY_NAMES[d]}</span><select data-act="plan-day" data-day="${d}">
        <option value="">Rest</option>${state.routines.map((r) => `<option value="${r.id}" ${p[d] === r.id ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}
      </select></label>`).join('')}</div>
      <p class="small muted">Today's planned workout shows at the top of the Workout tab.</p>
      <h2>Routines</h2>`;
  }

  function viewRoutines() {
    return header('Routines') + `<main>
      ${planEditor()}
      ${state.routines.map((r) => `
        <a class="card" href="#/routine/${r.id}"><strong>${esc(r.name)}</strong>
        <span class="muted">${r.items.length} exercises · ${r.items.map((i) => esc(exById(i.exerciseId)?.name || '?')).join(', ')}</span></a>`).join('')}
      <button class="btn block" data-act="new-routine">+ New routine</button>
    </main>`;
  }

  function viewRoutine(id) {
    const r = routineById(id);
    if (!r) return header('Routine', { back: '#/routines' }) + '<main><p>Routine not found.</p></main>';
    return header(r.name, { back: '#/routines', right: `<button class="btn small primary" data-act="start" data-id="${r.id}">Start</button>` }) + `<main>
      <label class="field"><span>Name</span><input data-act="routine-name" data-id="${r.id}" value="${esc(r.name)}"></label>
      <h2>Exercises</h2>
      ${r.items.length ? '' : '<p class="muted">No exercises yet.</p>'}
      <div data-list="routine" data-id="${r.id}">
      ${r.items.map((it, i) => {
        const e = exById(it.exerciseId);
        if (!e) return '';
        return `<div class="item ${it.linkNext ? 'linked' : ''}" data-row="${i}">
          <span class="drag" data-drag aria-label="Drag to reorder">⠿</span>
          <div class="grow"><strong>${esc(e.name)}</strong><div class="small muted">${esc(e.levels[e.level])}</div></div>
          <label class="tgt"><input class="num" type="number" min="1" inputmode="numeric" value="${it.reps}" data-act="ri-reps" data-id="${r.id}" data-i="${i}" aria-label="${unitWord(e)}"><span>${unit(e) || 'reps'}</span></label>
          <span>×</span>
          <label class="tgt"><input class="num" type="number" min="1" inputmode="numeric" value="${it.sets}" data-act="ri-sets" data-id="${r.id}" data-i="${i}" aria-label="Sets"><span>sets</span></label>
          ${i < r.items.length - 1 ? `<button class="icon-btn link ${it.linkNext ? 'on' : ''}" data-act="ri-link" data-id="${r.id}" data-i="${i}" aria-label="Superset with next">⛓</button>` : '<span class="icon-btn link-ph"></span>'}
          <button class="icon-btn" data-act="ri-remove" data-id="${r.id}" data-i="${i}" aria-label="Remove">✕</button>
        </div>`;
      }).join('')}
      </div>
      ${r.items.length > 1 ? '<p class="small muted">Drag ⠿ to change the order. ⛓ makes a superset with the next exercise (no rest between them).</p>' : ''}
      <button class="btn block" data-act="ri-add" data-id="${r.id}">+ Add exercise</button>
      ${prepEditor(r, 'warmup')}
      ${prepEditor(r, 'cooldown')}
      <button class="btn block danger" data-act="delete-routine" data-id="${r.id}">Delete routine</button>
    </main>`;
  }

  function prepEditor(r, kind) {
    const list = r[kind] || [];
    return `<h2>${PREP_TITLE[kind]}</h2>
      ${list.map((x, k) => `<div class="item prep-edit">
        <div class="grow col gap4">
          <input data-act="prep-field" data-f="name" data-kind="${kind}" data-id="${r.id}" data-k="${k}" value="${esc(x.name)}" aria-label="Exercise">
          <input data-act="prep-field" data-f="amount" data-kind="${kind}" data-id="${r.id}" data-k="${k}" value="${esc(x.amount || '')}" placeholder="e.g. 30 s or 10 reps" aria-label="Amount">
        </div>
        <button class="icon-btn ${x.video ? 'on' : 'off'}" data-act="prep-video" data-kind="${kind}" data-id="${r.id}" data-k="${k}" aria-label="Video link">🔗</button>
        <div class="col">
          <button class="icon-btn" data-act="prep-move" data-dir="-1" data-kind="${kind}" data-id="${r.id}" data-k="${k}" aria-label="Move up">↑</button>
          <button class="icon-btn" data-act="prep-move" data-dir="1" data-kind="${kind}" data-id="${r.id}" data-k="${k}" aria-label="Move down">↓</button>
        </div>
        <button class="icon-btn" data-act="prep-remove" data-kind="${kind}" data-id="${r.id}" data-k="${k}" aria-label="Remove">✕</button>
      </div>`).join('')}
      <button class="btn small" data-act="prep-add" data-kind="${kind}" data-id="${r.id}">+ Add ${PREP_TITLE[kind].toLowerCase()} exercise</button>`;
  }

  // ---------- Exercises ----------
  function viewExercises(cat) {
    cat = cat || 'push';
    const list = state.exercises.filter((e) => e.category === cat);
    const groups = {};
    list.forEach((e) => (groups[e.group || 'Other'] = groups[e.group || 'Other'] || []).push(e));
    return header('Exercises') + `<main>
      <div class="seg">${CATEGORIES.map((c) => `<a href="#/exercises/${c.id}" class="${c.id === cat ? 'on' : ''}">${c.name}</a>`).join('')}</div>
      ${cat === 'skills' ? skillCards(list) : ''}
      ${Object.entries(groups).filter(([g, es]) => cat !== 'skills' || !es.every((e) => e.skill)).map(([g, es]) => `<h2>${esc(g)}</h2>${es.filter((e) => !(cat === 'skills' && e.skill)).map((e) => `
        <a class="card" href="#/exercise/${e.id}"><strong>${esc(e.name)}${e.video || Object.values(e.levelVideos || {}).some(Boolean) ? ' <span class="badge">▶</span>' : ''}</strong>
        <span class="muted">Level ${e.level + 1}/${e.levels.length}: ${esc(e.levels[e.level])} · ${fmtTarget(e.target, e)}</span></a>`).join('')}`).join('')}
      <button class="btn block" data-act="new-exercise" data-cat="${cat}">+ New exercise</button>
    </main>`;
  }

  function skillCards(list) {
    const skills = list.filter((e) => e.skill);
    if (!skills.length) return '';
    return `<p class="muted small">Each skill unlocks when you meet its requirements. They are checked from your logged workouts; a few you tick yourself.</p>
      ${skills.map((e) => {
        const reqs = skillReqs(e), done = reqs.filter((r) => r.done).length, open = done === reqs.length;
        return `<a class="card skill ${open ? 'open' : 'locked'}" href="#/exercise/${e.id}">
          <div class="row"><strong class="grow">${open ? '🔓' : '🔒'} ${esc(e.name)}</strong><span class="small muted">${open ? `Step ${e.level + 1}/${e.levels.length}` : `${done}/${reqs.length} requirements`}</span></div>
          <div class="bar"><i style="width:${open ? ((e.level + 1) / e.levels.length) * 100 : (done / Math.max(1, reqs.length)) * 100}%"></i></div>
          <span class="muted">${open ? esc(e.levels[e.level]) : reqs.filter((r) => !r.done).map((r) => esc(r.label)).join(' · ')}</span></a>`;
      }).join('')}`;
  }

  function skillPanel(e) {
    if (!e.skill) return '';
    const reqs = skillReqs(e), open = reqs.every((r) => r.done);
    return `<div class="skillbox ${open ? 'open' : ''}"><b>${open ? '🔓 Unlocked' : '🔒 Requirements to unlock'}</b>
      <ul class="reqs">${reqs.map((r) => `<li class="${r.done ? 'ok' : ''}">
        ${r.manual ? `<button class="chk ${r.done ? 'on' : ''}" data-act="skill-check" data-id="${e.id}" data-r="${r.id}" aria-label="Mark done">${r.done ? '✓' : ''}</button>`
          : `<span class="chk ${r.done ? 'on' : ''}">${r.done ? '✓' : ''}</span>`}
        <span class="grow">${esc(r.label)}${r.manual ? ' <span class="small muted">(tick yourself)</span>' : `<span class="small muted"> · best ${r.have}${r.unit} ${r.ex ? `<a href="#/exercise/${r.ex}">${esc(exById(r.ex)?.name || '')} ›</a>` : ''}</span>`}</span></li>`).join('')}</ul>
      <p class="small muted">${open ? 'Work up the ladder below. A step is suggested once you hit the target in 3 sessions.' : 'You can already practise the first step while you work on these.'}</p></div>`;
  }

  function viewExercise(id) {
    const e = exById(id);
    if (!e) return header('Exercise', { back: '#/exercises' }) + '<main><p>Exercise not found.</p></main>';
    const hist = historyFor(id);
    const u = unit(e);
    return header(e.name, { back: '#/exercises/' + e.category }) + `<main>
      <div class="stat-row">
        <div class="stat"><b>${e.level + 1}/${e.levels.length}</b><span>current level</span></div>
        <div class="stat"><b>${fmtTarget(e.target, e)}</b><span>target</span></div>
        <div class="stat"><b>${hist.length}</b><span>sessions</span></div>
      </div>
      ${skillPanel(e)}
      <div class="howto">${videoBtn(e, e.level, 'btn block primary')}
        <p class="small muted">${videoFor(e, e.level).found ? `Video for ${esc(e.levels[e.level])}.` : 'No video saved for this level yet. Add one with 🔗 below.'}</p></div>
      <h2>Progress</h2>
      ${chart(hist, e)}
      ${hist.length ? `<a class="btn small" href="#/progress/${e.id}">Full progress charts ›</a>` : ''}
      <h2>Progressions <span class="small muted">(tap one to make it current)</span></h2>
      <ol class="ladder">
        ${e.levels.map((l, i) => `<li class="${i === e.level ? 'cur' : ''}">
          <button class="lvl" data-act="set-level" data-id="${e.id}" data-to="${i}">${esc(l)}${i === e.level ? ' <em>current</em>' : ''}</button>
          ${e.levelVideos && e.levelVideos[l] ? `<a class="icon-btn play" href="${esc(e.levelVideos[l])}" target="_blank" rel="noopener" aria-label="Watch video">▶</a>` : ''}
          <button class="icon-btn ${e.levelVideos && e.levelVideos[l] ? 'on' : ''}" data-act="lvl-video" data-id="${e.id}" data-i="${i}" aria-label="Set video link">🔗</button>
          <button class="icon-btn" data-act="lvl-move" data-id="${e.id}" data-i="${i}" data-dir="-1" aria-label="Move up">↑</button>
          <button class="icon-btn" data-act="lvl-rename" data-id="${e.id}" data-i="${i}" aria-label="Rename">✎</button>
          <button class="icon-btn" data-act="lvl-delete" data-id="${e.id}" data-i="${i}" aria-label="Delete">✕</button>
        </li>`).join('')}
      </ol>
      <button class="btn small" data-act="lvl-add" data-id="${e.id}">+ Add level</button>
      <h2>Settings</h2>
      <div class="grid2">
        <label class="field"><span>Name</span><input data-act="ex-field" data-f="name" data-id="${e.id}" value="${esc(e.name)}"></label>
        <label class="field"><span>Category</span><select data-act="ex-field" data-f="category" data-id="${e.id}">
          ${CATEGORIES.map((c) => `<option value="${c.id}" ${c.id === e.category ? 'selected' : ''}>${c.name}</option>`).join('')}</select></label>
        <label class="field"><span>Muscle group</span><input data-act="ex-field" data-f="group" data-id="${e.id}" value="${esc(e.group)}"></label>
        <label class="field full"><span>Video link (used when a level has no video of its own)</span>
          <input type="url" inputmode="url" placeholder="https://www.youtube.com/shorts/..." data-act="ex-video" data-id="${e.id}" value="${esc(e.video || '')}"></label>
        <label class="field"><span>Equipment</span><input data-act="ex-field" data-f="equipment" data-id="${e.id}" value="${esc(e.equipment)}"></label>
        <label class="field"><span>Measured in</span><select data-act="ex-field" data-f="type" data-id="${e.id}">
          <option value="reps" ${e.type === 'reps' ? 'selected' : ''}>Reps</option>
          <option value="hold" ${e.type === 'hold' ? 'selected' : ''}>Hold (seconds)</option></select></label>
        <label class="field"><span>Target ${unitWord(e)} × sets</span><div class="row">
          <input class="num" type="number" min="1" data-act="ex-target" data-f="reps" data-id="${e.id}" value="${e.target.reps}" aria-label="${unitWord(e)}"> ×
          <input class="num" type="number" min="1" data-act="ex-target" data-f="sets" data-id="${e.id}" value="${e.target.sets}" aria-label="Sets"></div></label>
      </div>
      <h2>Log</h2>
      ${hist.length ? hist.slice().reverse().map(({ workout, entry }) => `
        <a class="logline" href="#/session/${workout.id}"><span>${fmtShort(workout.date)}</span>
        <span class="grow">${esc(entry.levelName)}${entry.effort ? ` <span class="eff-${entry.effort}">${EFFORT[entry.effort].split(' ')[0]}</span>` : ''}${entry.note ? ' 📝' : ''}</span><b>${entry.sets.map((s) => s.value + u).join(' · ')}</b></a>`).join('') : '<p class="muted">Not logged yet.</p>'}
      <button class="btn block danger" data-act="delete-exercise" data-id="${e.id}">Delete exercise</button>
    </main>`;
  }

  // SVG chart: best set per session; dot label = level number
  function chart(hist, e) {
    if (hist.length < 1) return '<p class="muted">Log a workout to see your progress here.</p>';
    const pts = hist.map(({ workout, entry }) => ({ d: workout.date, v: Math.max(...entry.sets.map((s) => s.value)), lvl: entry.levelIndex, tot: entry.sets.reduce((a, s) => a + s.value, 0) }));
    const W = 340, H = 160, P = 28;
    const maxV = Math.max(...pts.map((p) => p.v), e.target.reps) * 1.15;
    const x = (i) => P + (pts.length === 1 ? (W - 2 * P) / 2 : (i * (W - 2 * P)) / (pts.length - 1));
    const y = (v) => H - P - (v / maxV) * (H - 2 * P);
    const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
    const ty = y(e.target.reps);
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Best set per session">
      <line x1="${P}" x2="${W - P}" y1="${ty}" y2="${ty}" class="target"/>
      <text x="${W - P}" y="${ty - 4}" class="lbl" text-anchor="end">target ${e.target.reps}${unit(e)}</text>
      <path d="${line}" class="ln"/>
      ${pts.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.v)}" r="9" class="dot l${p.lvl % 6}"/><text x="${x(i)}" y="${y(p.v) + 3.5}" class="dl" text-anchor="middle">${p.lvl + 1}</text>
        <text x="${x(i)}" y="${H - 8}" class="lbl" text-anchor="middle">${i === 0 || i === pts.length - 1 || pts.length <= 6 ? fmtShort(p.d) : ''}</text>`).join('')}
    </svg>
    <p class="small muted">Best set per session. The number in each dot is the progression level you trained at.</p>`;
  }

  // ---------- Progress ----------
  let progRange = '4w';
  function viewProgress(exerciseId) {
    return header('Progress') + `<main>${window.FitProgress.render(state, { range: progRange, exercise: exerciseId })}</main>`;
  }

  // Tooltip for any chart element carrying data-tip (hover on desktop, tap on phone)
  const $tip = document.createElement('div');
  $tip.className = 'tip'; $tip.hidden = true; document.body.appendChild($tip);
  function showTip(el, x, y) {
    $tip.textContent = el.getAttribute('data-tip');
    $tip.hidden = false;
    const w = $tip.offsetWidth, h = $tip.offsetHeight;
    $tip.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, x - w / 2)) + 'px';
    $tip.style.top = Math.max(8, y - h - 14) + 'px';
    document.querySelectorAll('.tip-on').forEach((n) => n.classList.remove('tip-on'));
    el.classList.add('tip-on');
  }
  function hideTip() { $tip.hidden = true; document.querySelectorAll('.tip-on').forEach((n) => n.classList.remove('tip-on')); }
  document.addEventListener('pointermove', (ev) => {
    if (ev.pointerType === 'touch') return;
    const el = ev.target.closest && ev.target.closest('svg [data-tip]');
    if (el) showTip(el, ev.clientX, ev.clientY); else if (!$tip.hidden) hideTip();
  });
  document.addEventListener('pointerdown', (ev) => {
    const el = ev.target.closest && ev.target.closest('svg [data-tip]');
    if (el) showTip(el, ev.clientX, ev.clientY); else hideTip();
  });
  window.addEventListener('scroll', hideTip, { passive: true });
  window.addEventListener('hashchange', hideTip);

  // ---------- History ----------
  function viewHistory() {
    const ws = state.workouts.slice().reverse();
    return header('History') + `<main>
      ${ws.length ? ws.map((w) => `
        <a class="card" href="#/session/${w.id}"><strong>${esc(w.name)}</strong>
        <span class="muted">${fmtDate(w.date)} · ${w.entries.length} exercises · ${w.entries.reduce((a, e) => a + e.sets.length, 0)} sets</span></a>`).join('')
        : '<p class="muted">No workouts yet. Start one from the Workout tab.</p>'}
    </main>`;
  }

  function viewSession(id) {
    const w = state.workouts.find((x) => x.id === id);
    if (!w) return header('Workout', { back: '#/history' }) + '<main><p>Workout not found.</p></main>';
    const mins = w.end ? Math.max(1, Math.round((w.end - w.date) / 60000)) : null;
    return header(w.name, { back: '#/history' }) + `<main>
      <p class="muted">${fmtDate(w.date)}${mins ? ' · ' + mins + ' min' : ''}</p>
      ${w.entries.map((en) => `<section class="entry">
        <div class="entry-head"><a class="ex-name" href="#/exercise/${en.exerciseId}">${esc(en.name)}</a>${en.durationSec ? `<span class="ex-clock done">⏱ ${fmtDur(en.durationSec * 1000)}</span>` : ''}</div>
        <p class="small muted">Level ${en.levelIndex + 1}: ${esc(en.levelName)}${en.effort ? ` · <span class="eff-${en.effort}">${EFFORT[en.effort]}</span>` : ''}</p>
        ${en.note ? `<p class="small">📝 ${esc(en.note)}</p>` : ''}
        <p>${en.sets.map((s, i) => `<span class="pill">${i + 1}: ${s.value}${en.type === 'hold' ? 's' : ''}</span>`).join(' ')}</p>
      </section>`).join('')}
      ${w.warmupTotal || w.cooldownTotal ? `<p class="small muted">Warm-up ${w.warmupDone}/${w.warmupTotal} · Cool-down ${w.cooldownDone}/${w.cooldownTotal}</p>` : ''}
      ${w.notes ? `<h2>Notes</h2><p>${esc(w.notes)}</p>` : ''}
      <button class="btn block danger" data-act="delete-workout" data-id="${w.id}">Delete this workout</button>
    </main>`;
  }

  // ---------- Settings ----------
  function syncSection() {
    if (!window.FitSync) return '';
    const st = FitSync.status;
    if (!FitSync.signedIn) {
      return `<h2>Cloud sync</h2>
        <p class="muted small">Sign in to keep your data safe in the cloud and use it on your phone and PC. Use the same account on every device.</p>
        <form class="sync-form" data-form="auth">
          <input type="email" name="email" autocomplete="email" placeholder="Email" required>
          <input type="password" name="password" autocomplete="current-password" placeholder="Password (min. 6 characters)" minlength="6" required>
          <div class="row gap"><button class="btn primary grow" type="submit" name="mode" value="in">Sign in</button>
          <button class="btn grow" type="submit" name="mode" value="up">Create account</button></div>
        </form>
        ${st.error ? `<p class="small err">${esc(st.error)}</p>` : ''}
        ${authMsg ? `<p class="small ok">${esc(authMsg)}</p>` : ''}`;
    }
    const when = st.lastSync ? new Date(st.lastSync).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'not yet';
    return `<h2>Cloud sync</h2>
      <div class="sync-box">
        <div><b>${st.state === 'syncing' ? '⟳ Syncing…' : st.state === 'error' ? '⚠ Not synced' : '✓ Synced'}</b>
          <div class="small muted">Signed in as ${esc(FitSync.email || '')} · last sync ${when}</div></div>
        <button class="btn small" data-act="sync-now">Sync now</button>
      </div>
      ${st.error ? `<p class="small err">${esc(st.error)}</p>` : ''}
      <p class="small muted">Changes sync automatically a few seconds after you make them, and when you open the app.</p>
      <button class="btn small danger" data-act="sign-out">Sign out on this device</button>`;
  }
  let authMsg = '';

  function viewSettings() {
    return header('Settings', { back: '#/workout', right: '<span></span>' }) + `<main>
      <label class="field"><span>Rest timer after each set (seconds, 0 = off)</span>
        <input type="number" min="0" step="15" data-act="rest" value="${state.settings.restSeconds}"></label>
      ${syncSection()}
      <h2>Backup file</h2>
      <p class="muted small">${window.FitSync && FitSync.signedIn ? 'Your data is also kept in your cloud account. A backup file is an extra safety copy.' : 'Without cloud sync, your data is stored only on this device, in this browser. Export a backup now and then.'}
        Last export: ${state.settings.lastExport ? fmtDate(state.settings.lastExport) : 'never'}.</p>
      <div class="row gap">
        <button class="btn" data-act="export">Export backup</button>
        <button class="btn" data-act="import-pick">Import backup</button>
      </div>
      <h2>Reset</h2>
      <button class="btn danger" data-act="reset">Erase all data and restore the starter library</button>
      <h2>App version</h2>
      <div class="sync-box"><div><b>FitNotes ${APP_VERSION}</b><div class="small muted">${state.exercises.length} exercises · ${state.workouts.length} workouts logged</div></div>
        <button class="btn small" data-act="force-update">Update app</button></div>
      <p class="small muted">"Update app" reloads the newest version. Your data is not touched.</p>
    </main>`;
  }

  // ---------- sheets (bottom modal) ----------
  function openSheet(html) {
    $sheet.innerHTML = `<div class="sheet-bg" data-act="close-sheet"></div><div class="sheet-body">${html}</div>`;
    $sheet.hidden = false;
  }
  function closeSheet() { $sheet.hidden = true; $sheet.innerHTML = ''; pickCb = null; }

  let pickCb = null;
  function pickExercise(cb, cat) {
    pickCb = cb;
    renderPicker(cat || 'push', '');
  }
  function renderPicker(cat, q) {
    const ql = q.toLowerCase();
    const list = state.exercises.filter((e) => (q ? e.name.toLowerCase().includes(ql) : e.category === cat));
    openSheet(`<h2>Choose exercise</h2>
      <input class="search" type="search" placeholder="Search" value="${esc(q)}" data-act="pick-search" data-cat="${cat}">
      <div class="seg">${CATEGORIES.map((c) => `<button data-act="pick-cat" data-cat="${c.id}" class="${c.id === cat && !q ? 'on' : ''}">${c.name}</button>`).join('')}</div>
      <div class="pick-list">${list.map((e) => `<button class="card" data-act="pick" data-id="${e.id}"><strong>${esc(e.name)}</strong><span class="muted">${esc(e.group)} · ${esc(e.levels[e.level])}</span></button>`).join('') || '<p class="muted">Nothing here yet.</p>'}</div>
      <button class="btn block" data-act="close-sheet">Cancel</button>`);
    const s = $sheet.querySelector('.search');
    if (q) { s.focus(); s.setSelectionRange(q.length, q.length); }
  }

  // ---------- rest timer ----------
  let timerEnd = 0, timerInt = null;
  function startTimer() {
    const secs = Number(state.settings.restSeconds) || 0;
    if (!secs) return;
    timerEnd = Date.now() + secs * 1000;
    clearInterval(timerInt);
    timerInt = setInterval(tickTimer, 250);
    tickTimer();
  }
  function tickTimer() {
    const left = Math.ceil((timerEnd - Date.now()) / 1000);
    if (left <= 0) {
      $timer.innerHTML = '<div class="t-time">Go! 💪</div><div class="t-lbl">Rest over, next set</div><div class="t-btns"><button data-act="stop-timer">OK</button></div>';
      $timer.classList.add('over');
      clearInterval(timerInt);
      return;
    }
    $timer.hidden = false;
    $timer.classList.remove('over');
    $timer.innerHTML = `<div class="t-lbl">Rest</div><div class="t-time">${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}</div>
      <div class="t-btns"><button data-act="add-rest">+30s</button><button data-act="stop-timer">Skip</button></div>`;
  }
  function stopTimer() { clearInterval(timerInt); $timer.hidden = true; }

  // ---------- hold timer (static exercises): counts up, shows the target, fills in the seconds ----------
  let hold = null;
  function openHold(i, si) {
    const en = state.active.entries[i], e = exById(en.exerciseId), s = en.sets[si];
    stopTimer();
    hold = { i, si, start: Date.now(), target: Number(s.plan) || en.target.reps };
    openSheet(`<div class="holdbox">
      <p class="muted">${esc(e.name)} · ${esc(e.levels[en.levelIndex])} · set ${si + 1}</p>
      <div class="hold-time" id="holdTime">0</div>
      <p class="hold-target" id="holdTarget">target ${hold.target} s</p>
      <div class="hold-bar"><i id="holdBar"></i></div>
      <button class="btn block primary big" data-act="hold-stop">Stop and log</button>
      <button class="btn block" data-act="hold-cancel">Cancel</button></div>`);
    hold.int = setInterval(tickHold, 200);
  }
  function tickHold() {
    if (!hold) return;
    const secs = Math.floor((Date.now() - hold.start) / 1000);
    const t = document.getElementById('holdTime'), b = document.getElementById('holdBar'), tg = document.getElementById('holdTarget');
    if (!t) return;
    t.textContent = secs;
    b.style.width = Math.min(100, (secs / hold.target) * 100) + '%';
    const reached = secs >= hold.target;
    document.querySelector('.holdbox').classList.toggle('reached', reached);
    tg.textContent = reached ? `target ${hold.target} s reached ✓ keep going or stop` : `target ${hold.target} s`;
  }
  function stopHold(log) {
    if (!hold) return;
    clearInterval(hold.int);
    const { i, si, start } = hold; hold = null;
    closeSheet();
    if (log) {
      const a = state.active, en = a.entries[i], s = en.sets[si];
      s.value = Math.max(1, Math.round((Date.now() - start) / 1000));
      s.done = true;
      const now = Date.now();
      if (!en.startedAt) en.startedAt = a.lastTickAt || a.start;
      en.endedAt = now; a.lastTickAt = now;
      save(); render();
      if (!en.linkNext) startTimer();
    } else render();
  }

  // ---------- events ----------
  document.addEventListener('click', (ev) => {
    const t = ev.target.closest('[data-act]');
    if (!t || t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA') return;
    const d = t.dataset;
    const a = state.active;
    const i = d.i != null ? Number(d.i) : null;
    switch (d.act) {
      case 'start':
        if (state.active && !confirm('A workout is already in progress. Discard it and start a new one?')) return;
        startWorkout(d.id); break;
      case 'finish': finishWorkout(); break;
      case 'discard':
        if (confirm('Discard this workout? Nothing will be saved.')) { state.active = null; save(); stopTimer(); render(); }
        break;
      case 'add-entry':
        pickExercise((id) => { a.entries.push(newEntry(id)); save(); render(); }); break;
      case 'swap-entry':
        pickExercise((id) => { a.entries[i] = newEntry(id, a.entries[i].target); save(); render(); }, exById(a.entries[i].exerciseId)?.category); break;
      case 'remove-entry':
        if (confirm('Remove this exercise from the workout?')) { a.entries.splice(i, 1); save(); render(); } break;
      case 'move-entry': {
        const j = i + Number(d.dir);
        if (j < 0 || j >= a.entries.length) return;
        [a.entries[i], a.entries[j]] = [a.entries[j], a.entries[i]]; save(); render(); break;
      }
      case 'add-set': {
        const en = a.entries[i];
        const last = en.sets[en.sets.length - 1];
        en.sets.push({ plan: last ? (last.value ?? last.plan) : en.target.reps, value: null, done: false });
        save(); render(); break;
      }
      case 'step': {
        const s = a.entries[i].sets[Number(d.s)];
        const base = s.value == null || s.value === '' ? Number(s.plan) || 0 : Number(s.value);
        s.value = Math.max(0, base + Number(d.dir));
        save();
        const inp = t.parentElement.querySelector('input');
        if (inp) inp.value = s.value;
        break;
      }
      case 'remove-set': a.entries[i].sets.splice(Number(d.s), 1); save(); render(); break;
      case 'tick': {
        const s = a.entries[i].sets[Number(d.s)];
        const en = a.entries[i];
        if (!s.done && (s.value == null || s.value === '')) s.value = s.plan;
        s.done = !s.done;
        if (s.done) {
          const now = Date.now();
          if (!en.startedAt) en.startedAt = a.lastTickAt || a.start;
          en.endedAt = now;
          a.lastTickAt = now;
        }
        save(); render();
        if (s.done && !en.linkNext) startTimer();
        break;
      }
      case 'close-sheet': if (hold) { stopHold(false); break; } closeSheet(); render(); break;
      case 'apply-level': {
        const e = exById(d.id); e.level = Number(d.to); save();
        t.parentElement.innerHTML = `<p>✓ ${esc(e.name)} is now at "${esc(e.levels[e.level])}". Keep the same target or edit it on the exercise page.</p>`;
        break;
      }
      case 'update-routine': {
        const r = routineById(d.id);
        r.items = finishSheetActive.entries.map((en) => ({ exerciseId: en.exerciseId, sets: en.target.sets, reps: en.target.reps }));
        save(); t.parentElement.innerHTML = `<p>✓ "${esc(r.name)}" updated.</p>`; break;
      }
      case 'prep-tick': {
        const x = a[d.kind][Number(d.k)]; x.done = !x.done; save(); render(); break;
      }
      case 'prep-add': {
        const r = routineById(d.id); r[d.kind] = r[d.kind] || [];
        r[d.kind].push({ name: 'New exercise', amount: '30 s' }); save(); render(); break;
      }
      case 'prep-remove': routineById(d.id)[d.kind].splice(Number(d.k), 1); save(); render(); break;
      case 'prep-move': {
        const list = routineById(d.id)[d.kind], k = Number(d.k), j = k + Number(d.dir);
        if (j < 0 || j >= list.length) return;
        [list[k], list[j]] = [list[j], list[k]]; save(); render(); break;
      }
      case 'prep-video': {
        const x = routineById(d.id)[d.kind][Number(d.k)];
        const url = prompt(`Video link for "${x.name}" (leave empty to use a YouTube search)`, x.video || '');
        if (url === null) return;
        const u = url.trim();
        if (u && !isUrl(u)) { alert('That does not look like a link. It should start with https://'); return; }
        if (u) x.video = u; else delete x.video;
        save(); render(); break;
      }
      case 'new-routine': {
        const name = prompt('Routine name', 'New routine');
        if (!name) return;
        const r = { id: uid(), name: name.trim(), items: [], warmup: [], cooldown: [] };
        state.routines.push(r); save(); go('#/routine/' + r.id); break;
      }
      case 'delete-routine':
        if (confirm('Delete this routine? Your logged workouts are kept.')) { state.routines = state.routines.filter((r) => r.id !== d.id); state.deletedRoutines = [...new Set([...(state.deletedRoutines || []), d.id])]; Object.keys(plan()).forEach((k) => { if (plan()[k] === d.id) delete plan()[k]; }); save(); go('#/routines'); }
        break;
      case 'ri-add': {
        const r = routineById(d.id);
        pickExercise((id) => { const e = exById(id); r.items.push({ exerciseId: id, sets: e.target.sets, reps: e.target.reps }); save(); closeSheet(); render(); });
        break;
      }
      case 'ri-remove': routineById(d.id).items.splice(i, 1); save(); render(); break;
      case 'ri-move': {
        const items = routineById(d.id).items, j = i + Number(d.dir);
        if (j < 0 || j >= items.length) return;
        [items[i], items[j]] = [items[j], items[i]]; save(); render(); break;
      }
      case 'new-exercise': {
        const name = prompt('Exercise name');
        if (!name) return;
        const e = { id: uid(), name: name.trim(), category: d.cat || 'push', group: 'Other', equipment: '', type: 'reps', levels: [name.trim()], level: 0, target: { sets: 3, reps: 8 } };
        state.exercises.push(e); save(); go('#/exercise/' + e.id); break;
      }
      case 'delete-exercise':
        if (confirm('Delete this exercise? It will be removed from routines. Logged workouts are kept.')) {
          state.exercises = state.exercises.filter((e) => e.id !== d.id);
          state.deletedExercises = [...new Set([...(state.deletedExercises || []), d.id])];
          state.routines.forEach((r) => (r.items = r.items.filter((it) => it.exerciseId !== d.id)));
          save(); go('#/exercises');
        }
        break;
      case 'set-level': exById(d.id).level = Number(d.to); save(); render(); break;
      case 'lvl-add': {
        const name = prompt('New level name (added as the hardest level)');
        if (!name) return;
        exById(d.id).levels.push(name.trim()); save(); render(); break;
      }
      case 'lvl-video': {
        const e = exById(d.id), lvl = e.levels[i];
        e.levelVideos = e.levelVideos || {};
        const url = prompt(`Video link for "${lvl}" (leave empty to remove)`, e.levelVideos[lvl] || '');
        if (url === null) return;
        const u = url.trim();
        if (u && !isUrl(u)) { alert('That does not look like a link. It should start with https://'); return; }
        e.levelVideos[lvl] = u; save(); render(); break;
      }
      case 'lvl-rename': {
        const e = exById(d.id);
        const name = prompt('Rename level', e.levels[i]);
        if (!name) return;
        const old = e.levels[i];
        e.levels[i] = name.trim();
        if (e.levelVideos && e.levelVideos[old] !== undefined && old !== e.levels[i]) { e.levelVideos[e.levels[i]] = e.levelVideos[old]; delete e.levelVideos[old]; }
        save(); render(); break;
      }
      case 'lvl-delete': {
        const e = exById(d.id);
        if (e.levels.length === 1) { alert('An exercise needs at least one level.'); return; }
        if (!confirm(`Delete level "${e.levels[i]}"?`)) return;
        e.levels.splice(i, 1);
        if (e.level >= i && e.level > 0) e.level--;
        save(); render(); break;
      }
      case 'lvl-move': {
        const e = exById(d.id), j = i - 1;
        if (j < 0) return;
        [e.levels[i], e.levels[j]] = [e.levels[j], e.levels[i]];
        if (e.level === i) e.level = j; else if (e.level === j) e.level = i;
        save(); render(); break;
      }
      case 'delete-workout':
        if (confirm('Delete this workout from your history?')) {
          state.workouts = state.workouts.filter((w) => w.id !== d.id);
          state.deletedWorkouts = Object.assign(tombsOf(state), { [d.id]: Date.now() });
          save(); go('#/history');
        }
        break;
      case 'export': {
        const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = `fitnotes-backup-${new Date().toISOString().slice(0, 10)}.json`;
        link.click();
        state.settings.lastExport = Date.now(); persist(); render();
        break;
      }
      case 'reset':
        if (confirm(window.FitSync && FitSync.signedIn
          ? 'Erase ALL workouts, routines and exercises, on this device AND in your cloud account? Export a backup first if unsure.'
          : 'Erase ALL workouts, routines and exercises on this device? Export a backup first if unsure.')) {
          const gone = tombsOf(state), now = Date.now();
          state.workouts.forEach((w) => { gone[w.id] = now; });
          state = seed(); state.deletedWorkouts = gone; save(); go('#/workout'); render();
        }
        break;
      case 'force-update': {
        // Drop the offline cache and service worker, then load everything fresh. Data in localStorage stays.
        t.disabled = true; t.textContent = 'Updating…';
        const regs = 'serviceWorker' in navigator ? navigator.serviceWorker.getRegistrations() : Promise.resolve([]);
        Promise.all([
          regs.then((rs) => Promise.all(rs.map((r) => r.unregister()))),
          'caches' in window ? caches.keys().then((ks) => Promise.all(ks.map((k) => caches.delete(k)))) : null,
        ]).finally(() => location.replace(location.pathname + '?u=' + Date.now() + '#/settings'));
        break;
      }
      case 'hold': openHold(i, Number(d.s)); break;
      case 'hold-stop': stopHold(true); break;
      case 'hold-cancel': stopHold(false); break;
      case 'effort': { const en = a.entries[i]; en.effort = en.effort === d.v ? undefined : d.v; save(); render(); break; }
      case 'toggle-note': { const en = a.entries[i]; en.showNote = !(en.showNote || en.note); save(); render(); break; }
      case 'link-next': { const en = a.entries[i]; en.linkNext = !en.linkNext; save(); render(); break; }
      case 'ri-link': { const it = routineById(d.id).items[i]; it.linkNext = !it.linkNext; save(); render(); break; }
      case 'skill-check': { const k = `${d.id}:${d.r}`; state.skillChecks = state.skillChecks || {}; state.skillChecks[k] = !state.skillChecks[k]; save(); render(); break; }
      case 'deload-snooze': state.settings.deloadSnooze = Date.now(); save(); render(); break;
      case 'import-pick': $import.click(); break;
      case 'sync-now': FitSync.syncNow(); break;
      case 'sign-out':
        if (confirm('Sign out on this device? Your data stays on this device and in the cloud.')) { FitSync.signOut(); render(); }
        break;
      case 'backup-snooze': state.settings.backupSnooze = Date.now(); persist(); render(); break;
      case 'pick': { const cb = pickCb; closeSheet(); cb && cb(d.id); render(); break; }
      case 'pick-cat': renderPicker(d.cat, ''); break;
      case 'prog-range': progRange = d.range; render(); break;
      case 'add-rest': timerEnd += 30000; tickTimer(); break;
      case 'stop-timer': stopTimer(); break;
    }
  });

  document.addEventListener('input', (ev) => {
    const t = ev.target, d = t.dataset;
    const a = state.active;
    switch (d.act) {
      case 'set-val': {
        const s = a.entries[Number(d.i)].sets[Number(d.s)];
        s.value = t.value === '' ? null : Number(t.value); save(); break;
      }
      case 'notes': a.notes = t.value; save(); break;
      case 'entry-note': a.entries[Number(d.i)].note = t.value; save(); break;
      case 'routine-name': routineById(d.id).name = t.value; save(); break;
      case 'prep-field': routineById(d.id)[d.kind][Number(d.k)][d.f] = t.value; save(); break;
      case 'pick-search': renderPicker(d.cat, t.value); break;
      case 'ex-field': if (t.tagName === 'INPUT') { exById(d.id)[d.f] = t.value; save(); } break;
    }
  });

  document.addEventListener('change', (ev) => {
    const t = ev.target, d = t.dataset;
    const a = state.active;
    const pos = (v, min = 1) => Math.max(min, Math.round(Number(v) || min));
    switch (d.act) {
      case 'ex-video': {
        const u = t.value.trim();
        if (u && !isUrl(u)) { alert('That does not look like a link. It should start with https://'); t.value = exById(d.id).video || ''; return; }
        exById(d.id).video = u; save(); render(); break;
      }
      case 'plan-day': if (t.value) plan()[d.day] = t.value; else delete plan()[d.day]; save(); break;
      case 'prog-ex': go('#/progress/' + t.value); break;
      case 'level': a.entries[Number(d.i)].levelIndex = Number(t.value); save(); render(); break;
      case 'ri-sets': routineById(d.id).items[Number(d.i)].sets = pos(t.value); save(); break;
      case 'ri-reps': routineById(d.id).items[Number(d.i)].reps = pos(t.value); save(); break;
      case 'ex-field': exById(d.id)[d.f] = t.value; save(); render(); break;
      case 'ex-target': exById(d.id).target[d.f] = pos(t.value); save(); render(); break;
      case 'rest': state.settings.restSeconds = pos(t.value, 0); save(); break;
    }
  });

  // ---------- import ----------
  // The file input lives outside the re-rendered page. On phones, coming back from the file picker
  // triggers a sync that re-renders Settings; an input inside the page would be replaced before its
  // change event arrives, and the import would silently do nothing.
  const $import = document.createElement('input');
  $import.type = 'file';
  $import.accept = 'application/json,.json,text/plain';
  $import.hidden = true;
  document.body.appendChild($import);
  $import.addEventListener('change', () => {
    const f = $import.files[0];
    if (!f) return;
        f.text().then((txt) => {
          const s = JSON.parse(txt);
          if (!s.exercises || !s.workouts || !s.routines) throw new Error('Not a FitNotes backup');
          const have = new Set(state.workouts.map((w) => w.id));
          const fresh = s.workouts.filter((w) => !have.has(w.id)).length;
          if (!confirm(`Import this backup?\n\nIt has ${s.workouts.length} workout${s.workouts.length === 1 ? '' : 's'} (${fresh} not on this device yet). They are added to your history, and the exercises, routines and settings from the file replace the current ones.`)) return;
          // Merge: keep workouts already here, add/overwrite with the file's, and mark them as just
          // imported so cloud sync treats them as new (even if they were deleted before).
          const now = Date.now();
          const byId = new Map(state.workouts.map((w) => [w.id, w]));
          s.workouts.forEach((w) => byId.set(w.id, { ...w, touchedAt: now }));
          const tombs = tombsOf(state);
          s.workouts.forEach((w) => { delete tombs[w.id]; });
          const active = state.active;
          state = s;
          state.workouts = [...byId.values()].sort((x, y) => x.date - y.date);
          state.deletedWorkouts = tombs;
          state.active = active || s.active || null;
          state.settings = Object.assign({ restSeconds: 90 }, s.settings);
          applySeedSkills(state); applySeedVideos(state); applySeedPrep(state);
          save();
          if (window.FitSync && FitSync.signedIn) FitSync.syncNow();
          alert(`Imported ${s.workouts.length} workout${s.workouts.length === 1 ? '' : 's'} from the file. You now have ${state.workouts.length} in your history. (FitNotes ${APP_VERSION}${window.FitSync && FitSync.signedIn ? ', syncing to the cloud' : ''})`);
          go('#/history'); render();
        }).catch((err) => alert('Import failed: ' + err.message));
    $import.value = ''; // allow picking the same file again
  });

  // ---------- drag to reorder (routine items and workout exercises) ----------
  let drag = null;
  document.addEventListener('pointerdown', (ev) => {
    const h = ev.target.closest('[data-drag]');
    if (!h) return;
    const item = h.closest('[data-row]');
    const list = item && item.parentElement;
    if (!list || !list.dataset.list) return;
    ev.preventDefault();
    const rect = item.getBoundingClientRect();
    drag = { item, list, from: Number(item.dataset.row), offset: ev.clientY - rect.top, y: ev.clientY };
    item.classList.add('dragging');
    h.setPointerCapture(ev.pointerId);
    drag.scroll = setInterval(autoScroll, 16);
  });
  function autoScroll() {
    if (!drag) return;
    const edge = 80, h = window.innerHeight;
    if (drag.y < edge) window.scrollBy(0, -8);
    else if (drag.y > h - edge - 60) window.scrollBy(0, 8);
    placeDragged();
  }
  function placeDragged() {
    const others = [...drag.list.children].filter((c) => c.dataset.row != null && c !== drag.item);
    const before = others.find((c) => { const r = c.getBoundingClientRect(); return drag.y < r.top + r.height / 2; });
    if (before) { if (drag.item.nextElementSibling !== before) drag.list.insertBefore(drag.item, before); }
    else if (drag.list.lastElementChild !== drag.item) drag.list.appendChild(drag.item);
  }
  document.addEventListener('pointermove', (ev) => {
    if (!drag) return;
    drag.y = ev.clientY;
    placeDragged();
  });
  function endDrag() {
    if (!drag) return;
    clearInterval(drag.scroll);
    const rows = [...drag.list.children].filter((c) => c.dataset.row != null);
    const to = rows.indexOf(drag.item);
    const { from, list } = drag;
    drag = null;
    const arr = list.dataset.list === 'routine' ? routineById(list.dataset.id).items : state.active && state.active.entries;
    if (arr && to !== from && to >= 0) { const [m] = arr.splice(from, 1); arr.splice(to, 0, m); save(); }
    render();
  }
  document.addEventListener('pointerup', endDrag);
  document.addEventListener('pointercancel', endDrag);

  // Live clocks: any element with data-since shows time elapsed since that timestamp
  setInterval(() => {
    document.querySelectorAll('[data-since]').forEach((el) => { el.textContent = fmtDur(Date.now() - Number(el.dataset.since)); });
  }, 1000);

  // ---------- sign-in form ----------
  document.addEventListener('submit', async (ev) => {
    const f = ev.target;
    if (f.dataset.form !== 'auth') return;
    ev.preventDefault();
    const mode = ev.submitter && ev.submitter.value;
    const email = f.email.value.trim(), password = f.password.value;
    [...f.querySelectorAll('button')].forEach((b) => (b.disabled = true));
    authMsg = '';
    try {
      if (mode === 'up') {
        const r = await FitSync.signUp(email, password);
        if (r === 'confirm-email') authMsg = 'Account created. Check your email and tap the confirmation link, then sign in here.';
      } else {
        await FitSync.signIn(email, password);
      }
    } catch (e) {
      FitSync.status.error = e.message;
    }
    render();
  });

  // ---------- go ----------
  if (window.FitSync) {
    FitSync.init({
      getState: () => state,
      // Replace local data with the merged copy from the cloud (no new edit stamp, no new sync).
      setState: (s) => {
        state = s;
        state.settings = Object.assign({ restSeconds: 90 }, s.settings);
        applySeedVideos(state); applySeedPrep(state);
        persist();
        const ae = document.activeElement;
        if (!ae || !/INPUT|TEXTAREA|SELECT/.test(ae.tagName)) render();
      },
      rerender: () => { if (route().name === 'settings') render(); },
    });
  }
  render();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    // When a new version takes over, reload once so the page runs the new code.
    const hadController = !!navigator.serviceWorker.controller;
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController && !reloaded) { reloaded = true; location.reload(); }
    });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' })
      .then((reg) => reg.update())
      .catch((e) => console.warn('SW registration failed', e));
  }
  window.__fitnotes = { get state() { return state; } }; // for debugging
})();
