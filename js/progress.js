/* FitNotes — Progress page: overview + per-exercise charts.
   Pure rendering: takes the app state and returns HTML. Hover tooltips are wired once in app.js
   via [data-tip] attributes. */
(function () {
  'use strict';

  const DAY = 86400000;
  // Category colors (validated categorical slots 1-3 for dark surfaces)
  const CAT_COLORS = { push: '#338ced', pull: '#e76624', legs: '#00a888', skills: '#9887ef' };
  const CAT_NAMES = { push: 'Push', pull: 'Pull', legs: 'Legs', skills: 'Skills' };
  // One-hue sequential ramp (app green), dim -> bright, for the calendar heatmap
  const HEAT = ['#22302a', '#1f5c3a', '#2a8a50', '#3fbf6e', '#4ade80'];
  const SERIES = { total: '#338ced', best: '#e76624' };

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtShort = (ts) => new Date(ts).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  const fmtDay = (ts) => new Date(ts).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  const fmtMin = (ms) => { const m = Math.round(ms / 60000); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`; };
  const dayStart = (ts) => { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const weekStart = (ts) => { const d = new Date(dayStart(ts)); const wd = (d.getDay() + 6) % 7; d.setDate(d.getDate() - wd); return d.getTime(); };
  const addDays = (ts, n) => { const d = new Date(ts); d.setDate(d.getDate() + n); return d.getTime(); };
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  const entryTotal = (en) => sum(en.sets.map((s) => Number(s.value) || 0));
  const entryBest = (en) => Math.max(0, ...en.sets.map((s) => Number(s.value) || 0));

  const RANGES = [
    { id: '4w', name: '4 weeks', weeks: 4 },
    { id: '3m', name: '3 months', weeks: 13 },
    { id: 'all', name: 'All time', weeks: null },
  ];

  function rangeStart(range, workouts) {
    const r = RANGES.find((x) => x.id === range) || RANGES[0];
    if (r.weeks) return addDays(weekStart(Date.now()), -7 * (r.weeks - 1));
    return workouts.length ? weekStart(workouts[0].date) : weekStart(Date.now());
  }

  function weeksBetween(from) {
    const out = [];
    for (let w = from; w <= Date.now(); w = addDays(w, 7)) out.push(w);
    return out;
  }

  // Level-ups derived from history: the first session at a level higher than any before it.
  function levelUps(state) {
    const best = {}, out = [];
    const ws = state.workouts.slice().sort((a, b) => a.date - b.date);
    for (const w of ws) for (const en of w.entries) {
      if (!en.sets.length) continue;
      const prev = best[en.exerciseId];
      if (prev != null && en.levelIndex > prev) out.push({ date: w.date, exerciseId: en.exerciseId, name: en.name, from: prev, to: en.levelIndex, levelName: en.levelName });
      if (prev == null || en.levelIndex > prev) best[en.exerciseId] = en.levelIndex;
    }
    return out;
  }

  // Weekly streak: consecutive weeks (ending this week or last week) with at least one workout.
  function weekStreak(workouts) {
    const weeks = new Set(workouts.map((w) => weekStart(w.date)));
    let w = weekStart(Date.now());
    if (!weeks.has(w)) w = addDays(w, -7);
    let n = 0;
    while (weeks.has(w)) { n++; w = addDays(w, -7); }
    return n;
  }

  // ---------- chart primitives ----------
  const W = 340;

  function axisY(max, H, P, unitLbl) {
    const ticks = niceTicks(max);
    const y = (v) => H - P.b - (v / ticks[ticks.length - 1]) * (H - P.t - P.b);
    const grid = ticks.map((t) => `<line class="grid" x1="${P.l}" x2="${W - P.r}" y1="${y(t)}" y2="${y(t)}"/>
      <text class="lbl" x="${P.l - 6}" y="${y(t) + 3.5}" text-anchor="end">${t}</text>`).join('');
    return { y, grid, top: ticks[ticks.length - 1], unitLbl };
  }
  function niceTicks(max) {
    max = Math.max(1, max);
    const raw = max / 4, mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw) || mag * 10;
    const top = Math.ceil(max / step) * step;
    const out = [];
    for (let v = 0; v <= top + 1e-9; v += step) out.push(Math.round(v * 100) / 100);
    return out;
  }

  // Bars: data = [{label, value, tip}] ; single color
  function barChart(data, color, opts = {}) {
    const H = 150, P = { t: 12, r: 8, b: 22, l: 30 };
    const ax = axisY(Math.max(...data.map((d) => d.value), 1), H, P);
    const n = data.length, slot = (W - P.l - P.r) / n, bw = Math.max(3, Math.min(28, slot - 2));
    const every = Math.ceil(n / 6);
    const bars = data.map((d, i) => {
      const x = P.l + i * slot + (slot - bw) / 2, y = ax.y(d.value), h = H - P.b - y;
      return `<g data-tip="${esc(d.tip)}"><rect class="hit" x="${P.l + i * slot}" y="${P.t}" width="${slot}" height="${H - P.t - P.b}"/>
        ${d.value ? `<path d="${roundTop(x, y, bw, h)}" fill="${color}"/>` : ''}</g>
        ${i % every === 0 ? `<text class="lbl" x="${x + bw / 2}" y="${H - 6}" text-anchor="middle">${esc(d.label)}</text>` : ''}`;
    }).join('');
    return `<svg class="chart pchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opts.label || '')}">${ax.grid}
      <line class="axis" x1="${P.l}" x2="${W - P.r}" y1="${H - P.b}" y2="${H - P.b}"/>${bars}</svg>`;
  }
  // rect with 4px rounded top corners, anchored to baseline
  function roundTop(x, y, w, h) {
    const r = Math.min(4, w / 2, h);
    return `M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h} Z`;
  }

  // Stacked bars: data = [{label, parts:{push,pull,legs}, tip}]
  function stackedChart(data, keys) {
    const H = 170, P = { t: 12, r: 8, b: 22, l: 34 };
    const ax = axisY(Math.max(1, ...data.map((d) => sum(keys.map((k) => d.parts[k] || 0)))), H, P);
    const n = data.length, slot = (W - P.l - P.r) / n, bw = Math.max(3, Math.min(28, slot - 2));
    const every = Math.ceil(n / 6);
    const bars = data.map((d, i) => {
      const x = P.l + i * slot + (slot - bw) / 2;
      let acc = 0;
      const visible = keys.filter((k) => d.parts[k]);
      const segs = visible.map((k, j) => {
        const v = d.parts[k], y0 = ax.y(acc), y1 = ax.y(acc + v);
        acc += v;
        const gap = j < visible.length - 1 ? 2 : 0; // 2px surface gap between segments
        const h = Math.max(0, y0 - y1 - gap);
        return j === visible.length - 1 ? `<path d="${roundTop(x, y1, bw, y0 - y1)}" fill="${CAT_COLORS[k]}"/>`
          : `<rect x="${x}" y="${y1 + gap}" width="${bw}" height="${h}" fill="${CAT_COLORS[k]}"/>`;
      }).join('');
      return `<g data-tip="${esc(d.tip)}"><rect class="hit" x="${P.l + i * slot}" y="${P.t}" width="${slot}" height="${H - P.t - P.b}"/>${segs}</g>
        ${i % every === 0 ? `<text class="lbl" x="${x + bw / 2}" y="${H - 6}" text-anchor="middle">${esc(d.label)}</text>` : ''}`;
    }).join('');
    return `<svg class="chart pchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Weekly reps by category">${ax.grid}
      <line class="axis" x1="${P.l}" x2="${W - P.r}" y1="${H - P.b}" y2="${H - P.b}"/>${bars}</svg>
      ${legend(keys.map((k) => ({ name: CAT_NAMES[k], color: CAT_COLORS[k] })))}`;
  }

  // Lines: pts = [{date, total, best, level, levelName}], series keys; markers on level change
  function lineChart(pts, series, unitLbl) {
    const H = 190, P = { t: 18, r: 40, b: 22, l: 30 };
    const ax = axisY(Math.max(1, ...pts.flatMap((p) => series.map((s) => p[s.key]))), H, P);
    const n = pts.length;
    const x = (i) => P.l + (n === 1 ? (W - P.l - P.r) / 2 : (i * (W - P.l - P.r)) / (n - 1));
    const colW = n === 1 ? W - P.l - P.r : (W - P.l - P.r) / (n - 1);
    let markers = '';
    pts.forEach((p, i) => {
      if (i > 0 && p.level !== pts[i - 1].level) {
        markers += `<line class="lvl-mark" x1="${x(i)}" x2="${x(i)}" y1="${P.t - 6}" y2="${H - P.b}"/>
          <text class="lbl lvl-lbl" x="${x(i) + 3}" y="${P.t}">L${p.level + 1}</text>`;
      }
    });
    const lines = series.map((s) => {
      const d = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${ax.y(p[s.key]).toFixed(1)}`).join(' ');
      const dots = pts.map((p, i) => `<circle cx="${x(i)}" cy="${ax.y(p[s.key])}" r="4" fill="${s.color}" class="pt"/>`).join('');
      const last = pts[n - 1];
      return `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round"/>${dots}
        <text class="dlabel" x="${x(n - 1) + 7}" y="${ax.y(last[s.key]) + 4}">${last[s.key]}</text>`;
    }).join('');
    const hits = pts.map((p, i) => `<rect class="hit" data-tip="${esc(`${fmtDay(p.date)}\nLevel ${p.level + 1}: ${p.levelName}\n${series.map((s) => `${s.name}: ${p[s.key]}${unitLbl}`).join('\n')}`)}"
      x="${x(i) - colW / 2}" y="${P.t}" width="${colW}" height="${H - P.t - P.b}"/>`).join('');
    const every = Math.ceil(n / 5);
    const xl = pts.map((p, i) => (i % every === 0 || i === n - 1) && !(i !== n - 1 && n - 1 - i < every)
      ? `<text class="lbl" x="${x(i)}" y="${H - 6}" text-anchor="middle">${fmtShort(p.date)}</text>` : '').join('');
    return `<svg class="chart pchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Reps per workout">${ax.grid}
      <line class="axis" x1="${P.l}" x2="${W - P.r}" y1="${H - P.b}" y2="${H - P.b}"/>
      ${markers}${lines}${xl}${hits}</svg>
      ${legend(series.map((s) => ({ name: s.name, color: s.color })), markers ? '<span class="lg"><i class="lg-dash"></i>Level change</span>' : '')}`;
  }

  function legend(items, extra = '') {
    return `<div class="legend">${items.map((it) => `<span class="lg"><i style="background:${it.color}"></i>${esc(it.name)}</span>`).join('')}${extra}</div>`;
  }

  // Calendar heatmap: 7 rows (Mon..Sun) x weeks
  function heatmap(workouts, from) {
    const byDay = {};
    for (const w of workouts) {
      const d = dayStart(w.date);
      const o = byDay[d] || (byDay[d] = { reps: 0, n: 0, names: [] });
      o.n++; o.names.push(w.name); o.reps += sum(w.entries.map(entryTotal));
    }
    const weeks = weeksBetween(from).slice(-26);
    const max = Math.max(1, ...Object.values(byDay).map((o) => o.reps));
    const cell = Math.min(16, Math.floor((W - 30) / weeks.length) - 3), gap = 3;
    const Wd = 24 + weeks.length * (cell + gap), Hd = 7 * (cell + gap) + 16;
    const today = dayStart(Date.now());
    let cells = '';
    weeks.forEach((wk, wi) => {
      for (let d = 0; d < 7; d++) {
        const day = addDays(wk, d);
        if (day > today) continue;
        const o = byDay[day];
        const lvl = o ? Math.min(4, 1 + Math.floor((o.reps / max) * 3.999)) : 0;
        const tip = o ? `${fmtDay(day)}\n${o.names.join(', ')}\n${o.reps} reps` : `${fmtDay(day)}\nRest day`;
        cells += `<rect data-tip="${esc(tip)}" x="${24 + wi * (cell + gap)}" y="${d * (cell + gap)}" width="${cell}" height="${cell}" rx="3" fill="${HEAT[lvl]}"/>`;
      }
    });
    const dayLbl = ['M', '', 'W', '', 'F', '', 'S'].map((t, d) => t ? `<text class="lbl" x="0" y="${d * (cell + gap) + cell - 3}">${t}</text>` : '').join('');
    const monthLbl = weeks.map((wk, wi) => { const dt = new Date(wk); return dt.getDate() <= 7 || wi === 0 ? `<text class="lbl" x="${24 + wi * (cell + gap)}" y="${Hd - 2}">${dt.toLocaleDateString(undefined, { month: 'short' })}</text>` : ''; }).join('');
    return `<svg class="heat" viewBox="0 0 ${Wd} ${Hd}" style="max-width:${Wd * 1.6}px" role="img" aria-label="Training days">${dayLbl}${cells}${monthLbl}</svg>
      <div class="legend"><span class="lg">Less <span class="sqs">${HEAT.map((c) => `<i class="sq" style="background:${c}"></i>`).join('')}</span> More reps</span></div>`;
  }

  function tile(value, label, sub) {
    return `<div class="stat"><b>${value}</b><span>${label}</span>${sub ? `<span class="sub">${sub}</span>` : ''}</div>`;
  }

  // ---------- page ----------
  function render(state, opts) {
    const range = opts.range || '4w';
    const all = state.workouts.slice().sort((a, b) => a.date - b.date);
    const from = rangeStart(range, all);
    const ws = all.filter((w) => w.date >= from);
    const exById = (id) => state.exercises.find((e) => e.id === id);

    const seg = `<div class="seg">${RANGES.map((r) => `<button data-act="prog-range" data-range="${r.id}" class="${r.id === range ? 'on' : ''}">${r.name}</button>`).join('')}</div>`;

    if (!all.length) return `${seg}<p class="muted">Log your first workout and your progress will show up here.</p>`;

    // --- overview numbers
    const timed = ws.filter((w) => w.end && w.end > w.date);
    const avgTime = timed.length ? sum(timed.map((w) => w.end - w.date)) / timed.length : 0;
    const totalReps = sum(ws.map((w) => sum(w.entries.filter((e) => e.type !== 'hold').map(entryTotal))));
    const streak = weekStreak(all);
    const weeks = weeksBetween(from);
    const perWeek = weeks.map((wk) => {
      const n = ws.filter((w) => w.date >= wk && w.date < addDays(wk, 7)).length;
      return { label: fmtShort(wk), value: n, tip: `Week of ${fmtShort(wk)}\n${n} workout${n === 1 ? '' : 's'}` };
    });
    const avgPerWeek = ws.length / Math.max(1, weeks.length);

    const keys = ['push', 'pull', 'legs'];
    if (ws.some((w) => w.entries.some((e) => exById(e.exerciseId)?.category === 'skills'))) keys.push('skills');
    const byCat = weeks.map((wk) => {
      const parts = {};
      ws.filter((w) => w.date >= wk && w.date < addDays(wk, 7)).forEach((w) => w.entries.forEach((en) => {
        if (en.type === 'hold') return;
        const c = exById(en.exerciseId)?.category || 'push';
        parts[c] = (parts[c] || 0) + entryTotal(en);
      }));
      return { label: fmtShort(wk), parts, tip: `Week of ${fmtShort(wk)}\n${keys.map((k) => `${CAT_NAMES[k]}: ${parts[k] || 0} reps`).join('\n')}` };
    });
    const catTotals = keys.map((k) => ({ k, v: sum(byCat.map((d) => d.parts[k] || 0)) }));

    const ups = levelUps(state).filter((u) => u.date >= from).reverse();

    // --- per-exercise
    const trained = state.exercises.filter((e) => all.some((w) => w.entries.some((en) => en.exerciseId === e.id && en.sets.length)));
    const selId = trained.some((e) => e.id === opts.exercise) ? opts.exercise : trained[0]?.id;
    const ex = exById(selId);
    let exHtml = '<p class="muted">No exercises logged yet.</p>';
    if (ex) {
      const unitLbl = ex.type === 'hold' ? 's' : '';
      const sessions = [];
      for (const w of all) for (const en of w.entries) if (en.exerciseId === ex.id && en.sets.length) sessions.push({ w, en });
      const inRange = sessions.filter((s) => s.w.date >= from);
      const pts = inRange.map(({ w, en }) => ({ date: w.date, total: entryTotal(en), best: entryBest(en), level: en.levelIndex, levelName: en.levelName }));
      const series = [{ key: 'total', name: ex.type === 'hold' ? 'Total time' : 'Total reps', color: SERIES.total }, { key: 'best', name: ex.type === 'hold' ? 'Longest hold' : 'Best set', color: SERIES.best }];

      // PRs per level (all time)
      const lvls = {};
      for (const { w, en } of sessions) {
        const o = lvls[en.levelIndex] || (lvls[en.levelIndex] = { name: en.levelName, best: 0, bestDate: 0, total: 0, n: 0, first: w.date });
        const b = entryBest(en), t = entryTotal(en);
        if (b > o.best) { o.best = b; o.bestDate = w.date; }
        o.total = Math.max(o.total, t); o.n++;
      }
      const allBest = Math.max(...sessions.map((s) => entryBest(s.en)));
      const curLvl = lvls[ex.level];

      exHtml = `
        <label class="field"><span>Exercise</span><select data-act="prog-ex">
          ${['push', 'pull', 'legs', 'skills'].map((c) => {
            const list = trained.filter((e) => e.category === c);
            return list.length ? `<optgroup label="${CAT_NAMES[c]}">${list.map((e) => `<option value="${e.id}" ${e.id === ex.id ? 'selected' : ''}>${esc(e.name)}</option>`).join('')}</optgroup>` : '';
          }).join('')}
        </select></label>
        <div class="stat-row">
          ${tile(`${ex.level + 1}/${ex.levels.length}`, 'current level', esc(ex.levels[ex.level]))}
          ${tile(curLvl ? curLvl.best + unitLbl : '–', ex.type === 'hold' ? 'longest hold, this level' : 'best set, this level')}
          ${tile(allBest + unitLbl, ex.type === 'hold' ? 'longest hold, any level' : 'most reps in a set, any level')}
        </div>
        <h3>${ex.type === 'hold' ? 'Seconds' : 'Reps'} per workout</h3>
        ${pts.length ? lineChart(pts, series, unitLbl) : '<p class="muted">Not trained in this period.</p>'}
        <h3>Personal records by level</h3>
        <table class="tbl"><thead><tr><th>Level</th><th>Best set</th><th>Best total</th><th>Sessions</th></tr></thead><tbody>
          ${Object.keys(lvls).map(Number).sort((a, b) => b - a).map((li) => { const o = lvls[li]; return `<tr class="${li === ex.level ? 'cur' : ''}">
            <td>${li + 1}. ${esc(o.name)}</td><td>${o.best}${unitLbl}<div class="small muted">${fmtShort(o.bestDate)}</div></td><td>${o.total}${unitLbl}</td><td>${o.n}</td></tr>`; }).join('')}
        </tbody></table>
        <details class="tbl-wrap"><summary>Show data table</summary>
          <table class="tbl"><thead><tr><th>Date</th><th>Level</th><th>Sets</th><th>Total</th></tr></thead><tbody>
          ${inRange.slice().reverse().map(({ w, en }) => `<tr><td>${fmtShort(w.date)}</td><td>${en.levelIndex + 1}</td><td>${en.sets.map((s) => s.value).join(' · ')}</td><td>${entryTotal(en)}${unitLbl}</td></tr>`).join('')}
          </tbody></table></details>`;
    }

    return `${seg}
      <h2>Overview</h2>
      <div class="stat-row four">
        ${tile(ws.length, 'workouts')}
        ${tile(streak, streak === 1 ? 'week streak' : 'weeks streak')}
        ${tile(avgTime ? fmtMin(avgTime) : '–', 'avg workout')}
        ${tile(totalReps.toLocaleString(), 'total reps')}
      </div>

      <h3>Workouts per week <span class="muted small">· avg ${avgPerWeek.toFixed(1)}</span></h3>
      ${barChart(perWeek, '#4ade80', { label: 'Workouts per week' })}

      <h3>Training days</h3>
      ${heatmap(ws, from)}

      <h3>Weekly reps by category</h3>
      ${stackedChart(byCat, keys)}
      <p class="small muted">${catTotals.map((c) => `${CAT_NAMES[c.k]} ${c.v}`).join(' · ')} reps in this period. Holds are not counted.</p>

      <h3>Recent level-ups</h3>
      ${ups.length ? `<ul class="ups">${ups.slice(0, 8).map((u) => `<li><span class="muted">${fmtShort(u.date)}</span>
        <a href="#/exercise/${u.exerciseId}"><b>${esc(u.name)}</b></a>: moved to level ${u.to + 1}, ${esc(u.levelName)}</li>`).join('')}</ul>`
        : '<p class="muted">No level-ups in this period yet. Hit your target and the app will suggest the next level.</p>'}

      <h2>By exercise</h2>
      ${exHtml}`;
  }

  window.FitProgress = { render };
})();
