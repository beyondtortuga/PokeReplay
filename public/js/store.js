/* PokéReplay v3.1 · almacén local por cuenta + sincronización con /api (Cloudflare D1)
   - Cada correo de Cloudflare Access tiene su propia caché: localStorage["pokereplay-v3:<correo>"].
   - La cuenta se obtiene de GET /api/me. Cada POST /api/sync lleva la cabecera X-PR-Account; si la sesión
     de Access ya es de otra cuenta, el servidor responde 409 y no se mezcla nada (se cambia de cuenta).
   - El progreso de la v1 (pokeflix-library-v1) y la caché sin cuenta se adoptan UNA vez, en la primera cuenta. */
(function () {
  'use strict';
  var PREFIX = 'pokereplay-v3:', ACC_KEY = 'pokereplay-v3-account', CLAIM_KEY = 'pokereplay-v3-claimed', LOCAL = '~local';
  var listeners = [], account = null, S = null, byKey = {};
  var status = 'idle', timer = null, inflight = false;

  function empty() {
    return { v: 3, progress: {}, lists: { watchlist: {}, favorites: {} }, last: null,
      pending: { progress: {}, lists: { watchlist: {}, favorites: {} }, last: null }, lastSync: 0 };
  }
  function read(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function load(acc) { var s = read(PREFIX + acc) || empty(); if (!s.pending) s.pending = empty().pending; return s; }
  function save() { if (account) try { localStorage.setItem(PREFIX + account, JSON.stringify(S)); } catch (e) {} }
  function emit(w) { listeners.forEach(function (f) { try { f(w); } catch (e) {} }); }
  function setStatus(s) { status = s; emit('status'); }

  function mergeInto(dst, src, asPending) {
    Object.keys(src.progress || {}).forEach(function (v) {
      var r = src.progress[v];
      if (!dst.progress[v] || r.u > dst.progress[v].u) { dst.progress[v] = r; if (asPending) dst.pending.progress[v] = r; }
    });
    ['watchlist', 'favorites'].forEach(function (l) {
      var o = (src.lists || {})[l] || {};
      Object.keys(o).forEach(function (v) {
        if (!dst.lists[l][v] || o[v].u > dst.lists[l][v].u) { dst.lists[l][v] = o[v]; if (asPending) dst.pending.lists[l][v] = o[v]; }
      });
    });
    if (src.last && (!dst.last || src.last.u > dst.last.u)) { dst.last = src.last; if (asPending) dst.pending.last = src.last; }
  }

  // Progreso de la v1 → formato v3
  function fromV1() {
    var out = empty(), n = 0;
    try {
      var st = (read('pokeflix-library-v1') || {}).state || {}, prog = st.progress || {}, lastU = 0;
      Object.keys(prog).forEach(function (k) {
        var ep = byKey[k], it = prog[k];
        if (!ep || !it) return;
        var u = +it.openedAt || Date.now();
        out.progress[ep.v] = { p: 0, d: 0, w: !!it.watched, u: u }; n++;
        if (u > lastU) { lastU = u; out.last = { v: ep.v, u: u }; }
      });
    } catch (e) {}
    return { data: out, n: n };
  }

  // Primera cuenta que entra: adopta v1, la caché antigua sin cuenta (v3.0) y lo hecho sin conexión antes de saber la cuenta
  function claimLegacy() {
    if (localStorage.getItem(CLAIM_KEY)) return 0;
    var v1 = fromV1();
    mergeInto(S, v1.data, true);
    var old = read('pokereplay-v3'); if (old) mergeInto(S, old, true);
    var loc = read(PREFIX + LOCAL); if (loc) mergeInto(S, loc, true);
    try { localStorage.setItem(CLAIM_KEY, account); localStorage.removeItem('pokereplay-v3'); localStorage.removeItem(PREFIX + LOCAL); } catch (e) {}
    save();
    return v1.n;
  }

  function useAccount(acc) {
    if (acc === account) return;
    account = acc; S = load(acc);
    if (acc !== LOCAL) try { localStorage.setItem(ACC_KEY, acc); } catch (e) {}
    emit('account');
  }

  function identify() {
    return fetch('/api/me', { credentials: 'same-origin', redirect: 'manual', headers: { Accept: 'application/json' } })
      .then(function (r) {
        if (r.type === 'opaqueredirect' || r.status === 401 || r.status === 403) { setStatus('auth'); return null; }
        if (!r.ok || (r.headers.get('Content-Type') || '').indexOf('json') < 0) throw 0;
        return r.json().then(function (j) { return j.email ? String(j.email).toLowerCase() : null; });
      }).catch(function () { setStatus(navigator.onLine ? 'error' : 'offline'); return null; });
  }

  // Arranque: identifica la cuenta (o usa la última conocida si no hay red) y devuelve cuántos episodios v1 migró
  function init(keys) {
    byKey = keys;
    return identify().then(function (email) {
      if (email) { useAccount(email); var n = claimLegacy(); if (n) schedule(300); return n; }
      useAccount(localStorage.getItem(ACC_KEY) || LOCAL); return 0;
    });
  }

  function setProgress(v, p, d, w) {
    var cur = S.progress[v] || {};
    var rec = { p: Math.round((p || 0) * 10) / 10, d: Math.round(d || cur.d || 0), w: w === undefined ? !!cur.w : !!w, u: Date.now() };
    S.progress[v] = rec; S.pending.progress[v] = rec; save(); emit('progress');
  }
  function setLast(v) { S.last = { v: v, u: Date.now() }; S.pending.last = S.last; save(); }
  function toggleList(list, v, on) {
    var cur = S.lists[list][v];
    if (on === undefined) on = !(cur && cur.on);
    var rec = { on: !!on, u: Date.now() };
    S.lists[list][v] = rec; S.pending.lists[list][v] = rec; save(); emit('lists'); schedule(800);
    return on;
  }
  function inList(list, v) { var r = S.lists[list][v]; return !!(r && r.on); }
  function listItems(list) {
    var o = S.lists[list];
    return Object.keys(o).filter(function (v) { return o[v].on; }).sort(function (a, b) { return o[b].u - o[a].u; });
  }
  function hasPending() {
    var P = S && S.pending; if (!P) return false;
    return !!(Object.keys(P.progress).length || Object.keys(P.lists.watchlist).length || Object.keys(P.lists.favorites).length || P.last);
  }

  function sync() {
    if (inflight || !S) return Promise.resolve();
    if (!navigator.onLine) { setStatus('offline'); return Promise.resolve(); }
    if (account === LOCAL) { // aún no se sabe la cuenta: identificar antes de subir nada
      return identify().then(function (email) { if (email) { useAccount(email); claimLegacy(); return sync(); } });
    }
    inflight = true; setStatus('syncing');
    var acc = account, sent = JSON.parse(JSON.stringify(S.pending));
    return fetch('/api/sync', {
      method: 'POST', credentials: 'same-origin', redirect: 'manual', keepalive: true,
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json', 'X-PR-Account': acc },
      body: JSON.stringify(sent)
    }).then(function (r) {
      if (r.type === 'opaqueredirect' || r.status === 401 || r.status === 403) { setStatus('auth'); return; }
      if (r.status === 409) { // la sesión de Access es de otra cuenta: cambiar sin subir nada
        inflight = false;
        return identify().then(function (email) { if (email && email !== acc) { useAccount(email); claimLegacy(); return sync(); } });
      }
      var ct = r.headers.get('Content-Type') || '';
      if (!r.ok || ct.indexOf('application/json') < 0) throw new Error('api');
      return r.json().then(function (server) {
        if (acc !== account || server.email !== acc) return;
        var P = S.pending;
        Object.keys(sent.progress).forEach(function (v) { if (P.progress[v] && P.progress[v].u === sent.progress[v].u) delete P.progress[v]; });
        ['watchlist', 'favorites'].forEach(function (l) {
          Object.keys(sent.lists[l]).forEach(function (v) { if (P.lists[l][v] && P.lists[l][v].u === sent.lists[l][v].u) delete P.lists[l][v]; });
        });
        if (P.last && sent.last && P.last.u === sent.last.u) P.last = null;
        var before = JSON.stringify([S.progress, S.lists, S.last]);
        mergeInto(S, server, false); S.lastSync = Date.now(); save();
        if (JSON.stringify([S.progress, S.lists, S.last]) !== before) emit('remote');
        setStatus('ok');
      });
    }).catch(function () { setStatus(navigator.onLine ? 'error' : 'offline'); })
      .then(function () { inflight = false; save(); if (hasPending() && status === 'ok') schedule(3000); });
  }
  function schedule(ms) { clearTimeout(timer); timer = setTimeout(sync, ms || 2000); }

  window.addEventListener('online', function () { sync(); });
  window.addEventListener('offline', function () { setStatus('offline'); });
  document.addEventListener('visibilitychange', function () { if (hasPending() || document.visibilityState === 'visible') sync(); });
  setInterval(function () { if (hasPending()) sync(); }, 30000);

  window.PRStore = {
    get state() { return S; }, get status() { return status; }, get account() { return account === LOCAL ? null : account; },
    on: function (f) { listeners.push(f); }, init: init,
    setProgress: setProgress, setLast: setLast, toggleList: toggleList,
    inList: inList, listItems: listItems, sync: sync, schedule: schedule, hasPending: hasPending
  };
})();
