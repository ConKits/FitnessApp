/* FitNotes — cloud sync with Supabase (no library, plain fetch).
   The app stays offline-first: localStorage is the working copy, the cloud holds one JSON
   document per user (table public.fitnotes_state, protected by row level security).
   The publishable key below is meant to be public; the RLS policies are what keep data private. */
(function () {
  'use strict';

  const SUPABASE_URL = 'https://mbmqxxzkjxgghqhizpra.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_hxZ-MABdb0SsAd2mFTDIgQ_U60yWCQg';
  const TABLE = 'fitnotes_state';
  const AUTH_KEY = 'fitnotes.auth';
  const REDIRECT = 'https://conkits.github.io/FitnessApp/';

  let app = null;            // { getState, setState, rerender }
  let session = loadSession();
  let status = { state: session ? 'idle' : 'signed-out', lastSync: Number(localStorage.getItem('fitnotes.lastSync')) || 0, error: '' };
  let pushTimer = null, syncing = null, again = false;

  function loadSession() { try { return JSON.parse(localStorage.getItem(AUTH_KEY)); } catch (e) { return null; } }
  function storeSession(s) { session = s; if (s) localStorage.setItem(AUTH_KEY, JSON.stringify(s)); else localStorage.removeItem(AUTH_KEY); }
  function setStatus(patch) { Object.assign(status, patch); if (patch.lastSync) localStorage.setItem('fitnotes.lastSync', String(patch.lastSync)); app && app.rerender(); }

  // ---------- auth ----------
  async function authCall(path, body) {
    const r = await fetch(`${SUPABASE_URL}/auth/v1/${path}`, {
      method: 'POST', headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.msg || j.error_description || j.message || `Sign-in failed (${r.status})`);
    return j;
  }
  function keepSession(j) {
    storeSession({ access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Date.now() + (j.expires_in || 3600) * 1000, email: j.user && j.user.email, user_id: j.user && j.user.id });
  }
  async function signIn(email, password) {
    const j = await authCall('token?grant_type=password', { email, password });
    keepSession(j);
    setStatus({ state: 'idle', error: '' });
    await syncNow();
  }
  async function signUp(email, password) {
    const j = await authCall(`signup?redirect_to=${encodeURIComponent(REDIRECT)}`, { email, password });
    if (j.access_token) { keepSession(j); setStatus({ state: 'idle', error: '' }); await syncNow(); return 'signed-in'; }
    return 'confirm-email';
  }
  function signOut() {
    if (session) fetch(`${SUPABASE_URL}/auth/v1/logout`, { method: 'POST', headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${session.access_token}` } }).catch(() => {});
    storeSession(null);
    setStatus({ state: 'signed-out', error: '' });
  }
  async function token() {
    if (!session) throw new Error('Not signed in');
    if (Date.now() > session.expires_at - 60000) {
      try {
        const j = await authCall('token?grant_type=refresh_token', { refresh_token: session.refresh_token });
        keepSession(j);
      } catch (e) {
        if (navigator.onLine) { storeSession(null); setStatus({ state: 'signed-out', error: 'Your session expired. Please sign in again.' }); }
        throw e;
      }
    }
    return session.access_token;
  }

  // After the confirmation e-mail link, Supabase redirects here with tokens in the URL hash.
  function readRedirect() {
    const h = location.hash;
    if (!h.includes('access_token=')) return false;
    const p = new URLSearchParams(h.slice(1));
    let email = null, uid = null;
    try { const payload = JSON.parse(atob(p.get('access_token').split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); email = payload.email; uid = payload.sub; } catch (e) { /* ignore */ }
    storeSession({ access_token: p.get('access_token'), refresh_token: p.get('refresh_token'), expires_at: Date.now() + Number(p.get('expires_in') || 3600) * 1000, email, user_id: uid });
    history.replaceState(null, '', location.pathname + '#/settings');
    status.state = 'idle';
    return true;
  }

  // ---------- data ----------
  async function rest(method, query, body) {
    const t = await token();
    const r = await fetch(`${SUPABASE_URL}/rest/v1/${TABLE}${query}`, {
      method, cache: 'no-store',
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${t}`, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!r.ok) {
      const j = await r.json().catch(() => ({}));
      if (j.code === 'PGRST205' || j.code === '42P01') throw new Error('The cloud table is missing. Run the setup SQL in Supabase first.');
      throw new Error(j.message || `Sync failed (${r.status})`);
    }
    // Upserts answer with an empty body (status 200, 201 or 204), so only parse when there is text.
    const text = await r.text();
    return text ? JSON.parse(text) : null;
  }

  // What goes to the cloud: everything except the in-progress workout.
  function cloudCopy(st) { const c = JSON.parse(JSON.stringify(st)); delete c.active; return c; }

  // Merge local and cloud: workouts are combined by id (minus deleted ones); everything else
  // (library, routines, settings) comes from whichever copy was edited last.
  // Older versions stored deleted workouts as a list of ids; treat those as deleted long ago.
  function tombs(st) {
    const d = st.deletedWorkouts;
    if (Array.isArray(d)) return Object.fromEntries(d.map((id) => [id, 1]));
    return d || {};
  }

  function merge(local, remote) {
    const newer = (remote.updatedAt || 0) > (local.updatedAt || 0) ? remote : local;
    const out = JSON.parse(JSON.stringify(newer));
    // Deleted workouts: { id: deletedAt }. A workout saved or imported after its deletion comes back.
    const deleted = {};
    for (const src of [tombs(remote), tombs(local)]) for (const [id, t] of Object.entries(src)) deleted[id] = Math.max(deleted[id] || 0, t);
    const byId = new Map();
    for (const w of [...(remote.workouts || []), ...(local.workouts || [])]) {
      const prev = byId.get(w.id);
      if (!prev || (w.touchedAt || 0) >= (prev.touchedAt || 0)) byId.set(w.id, w);
    }
    out.workouts = [...byId.values()].filter((w) => !deleted[w.id] || (w.touchedAt || 0) > deleted[w.id]).sort((a, b) => a.date - b.date);
    out.deletedWorkouts = deleted;
    out.active = local.active || null;
    out.updatedAt = Math.max(local.updatedAt || 0, remote.updatedAt || 0);
    return out;
  }

  async function syncNow() {
    if (!session) return;
    if (syncing) { again = true; return syncing; } // run once more after the current one, to include new changes
    syncing = (async () => {
      setStatus({ state: 'syncing', error: '' });
      try {
        const rows = await rest('GET', `?select=data,updated_at&user_id=eq.${session.user_id}`);
        const local = app.getState();
        let merged = local;
        if (rows && rows.length && rows[0].data) {
          merged = merge(local, rows[0].data);
          app.setState(merged, true);
        }
        const before = rows && rows[0] ? JSON.stringify(rows[0].data) : '';
        const up = cloudCopy(merged);
        if (JSON.stringify(up) !== before) {
          await rest('POST', '', { user_id: session.user_id, data: up, updated_at: new Date().toISOString() });
        }
        setStatus({ state: 'idle', lastSync: Date.now(), error: '' });
      } catch (e) {
        setStatus({ state: session ? 'error' : 'signed-out', error: navigator.onLine ? e.message : 'Offline. Changes will sync when you are back online.' });
      } finally { syncing = null; if (again) { again = false; setTimeout(syncNow, 0); } }
    })();
    return syncing;
  }

  // Called by the app after every local save.
  function changed() {
    if (!session) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => { if (navigator.onLine) syncNow(); }, 2500);
  }

  function init(opts) {
    app = opts;
    const fromRedirect = readRedirect();
    window.addEventListener('online', () => syncNow());
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncNow(); });
    if (session && navigator.onLine) syncNow();
    return fromRedirect;
  }

  window.FitSync = {
    tombs, init, signIn, signUp, signOut, syncNow, changed,
    get status() { return status; },
    get email() { return session && session.email; },
    get signedIn() { return !!session; },
  };
})();
