/* Hyro runtime: the data layer the interface talks to.
   It mirrors the small document API the V1 interface was written against (doc/collection, onSnapshot),
   backed by Hyro's authenticated server API. Nothing private is cached on the device: state lives in memory only. */
(() => {
  const listeners = { doc: new Map(), col: new Map() };
  let state = null, since = null, timer = null, inflight = null, failures = 0;

  async function api(path, body, method) {
    const opts = { method: method || (body === undefined ? 'GET' : 'POST'), credentials: 'same-origin', headers: {} };
    if (body !== undefined) { opts.headers['content-type'] = 'application/json'; opts.body = JSON.stringify(body); }
    let r;
    try { r = await fetch('/api/' + path, opts); } catch (e) { throw new Error('You appear to be offline. Nothing was sent.'); }
    let d = {};
    try { d = await r.json(); } catch (e) { /* empty */ }
    if (r.status === 401) { location.href = (/authenticator/i.test(d.error || '') ? '/login/mfa' : '/login') + '?next=' + encodeURIComponent(location.pathname); throw new Error('Signed out'); }
    if (!r.ok) throw new Error(d.error || 'Request failed (' + r.status + ')');
    return d;
  }

  const byId = (arr) => new Map((arr || []).map((x) => [x.id, x]));
  function merge(d) {
    if (!state || !d.partial) { state = d; state._jobs = byId(d.jobs); return; }
    const keep = new Set(d.jobIds || []);
    for (const j of d.jobs || []) state._jobs.set(j.id, j);
    for (const id of [...state._jobs.keys()]) if (!keep.has(id)) state._jobs.delete(id);
    const { jobs, jobIds, partial, ...rest } = d;
    Object.assign(state, rest);
  }

  const view = (path) => {
    if (!state) return undefined;
    switch (path) {
      case 'profile/main': return state.profile;
      case 'settings/main': return state.settings;
      case 'meta/main': return { active: state.active, user: state.user, capabilities: state.capabilities, serverTime: state.serverTime };
      case 'jobs': return [...state._jobs.values()];
      case 'contacts': return state.contacts; case 'activity': return state.activity; case 'feedback': return state.feedback;
      case 'runs': return state.runs; case 'reviews': return state.reviews; case 'approvals': return state.approvals;
      default: return undefined;
    }
  };

  function emit() {
    for (const [path, set] of listeners.doc) { const v = view(path); for (const l of set) l.ok({ exists: v != null, data: () => v }); }
    for (const [path, set] of listeners.col) { const v = view(path) || []; for (const l of set) l.ok({ docs: v.map((x) => ({ id: x.id, data: () => x })) }); }
  }
  function fail(e) { for (const m of [listeners.doc, listeners.col]) for (const set of m.values()) for (const l of set) l.err && l.err(e); }

  const busy = () => state && (Object.keys(state.active || {}).length || [...state._jobs.values()].some((j) => j.progress && j.progress.running));
  function plan(ms) {
    clearTimeout(timer);
    const wait = ms ?? (document.hidden ? 60000 : busy() ? 2500 : 20000);
    timer = setTimeout(() => refresh(), wait);
  }

  async function refresh(full) {
    if (inflight) return inflight;
    inflight = (async () => {
      try {
        const q = !full && since && state ? '?since=' + encodeURIComponent(since) : '';
        const d = await api('state' + q);
        merge(d); since = d.serverTime; failures = 0; emit();
      } catch (e) { failures++; if (failures > 2 || !state) fail(e); }
      finally { inflight = null; plan(failures ? Math.min(60000, 3000 * 2 ** failures) : undefined); }
    })();
    return inflight;
  }

  function on(kind, path, ok, err) {
    const m = listeners[kind]; if (!m.has(path)) m.set(path, new Set());
    const l = { ok, err }; m.get(path).add(l);
    if (state) setTimeout(() => { const v = view(path); kind === 'doc' ? ok({ exists: v != null, data: () => v }) : ok({ docs: (v || []).map((x) => ({ id: x.id, data: () => x })) }); });
    else refresh();
    return () => m.get(path).delete(l);
  }

  const write = async (path, op, data) => { const r = await api('doc', { path, op, data }); setTimeout(() => refresh(), 400); return r; };
  window.hyroApi = api;
  window.hyroDb = {
    doc: (path) => ({
      onSnapshot: (ok, err) => on('doc', path, ok, err),
      get: async () => { if (!state) await refresh(); const v = view(path); return { exists: v != null, data: () => v }; },
      set: (data) => write(path, 'set', data),
      update: (data) => write(path, 'update', data),
    }),
    collection: (path) => ({ onSnapshot: (ok, err) => on('col', path, ok, err) }),
    refresh: (soon) => (soon ? (plan(300), Promise.resolve()) : refresh(true)),
  };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  addEventListener('online', () => refresh());
})();
