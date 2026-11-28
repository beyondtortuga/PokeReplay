/* PokéReplay v3 · interfaz (vanilla JS, sin build) */
(function () {
  'use strict';
  var Store = window.PRStore, I18N = window.PRI18n, T = I18N.t;
  var $main = document.getElementById('main');
  var D = { seasons: [], regions: [], episodes: [], byVid: {}, byKey: {}, bySeason: {} };
  var ES = null; // /data/episodes.es.json (nombres de temporadas/regiones y títulos en español); null hasta que se necesita
  var NEW_DAYS = 30;
  var player = null, playerVid = null, ytReady = null, saveTick = null, played = false;

  // ---------- utilidades ----------
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function norm(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
  function thumb(v, hq) { return 'https://i.ytimg.com/vi/' + v + (hq ? '/hqdefault.jpg' : '/mqdefault.jpg'); }
  function fmt(sec) { sec = Math.max(0, Math.floor(sec || 0)); var m = Math.floor(sec / 60), s = sec % 60; return m + ':' + (s < 10 ? '0' : '') + s; }
  function durSec(d) { if (!d) return 0; var p = d.split(':').map(Number); return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + (p[1] || 0); }
  function isES() { return I18N.lang === 'es' && !!ES; }
  function seasonNameEn(n) { var s = D.seasons.find(function (x) { return x.n === n; }); return s ? s.name : 'Season ' + n; }
  function seasonName(n) { return (isES() && ES.seasons[n]) || seasonNameEn(n); }
  function region(n) { return D.regions.find(function (r) { return n >= r.from && n <= r.to; }); }
  function regionName(r) { return (isES() && ES.regions[r.id] && ES.regions[r.id].region) || r.region; }
  function sagaName(r) { return (isES() && ES.regions[r.id] && ES.regions[r.id].saga) || r.saga; }
  // Título que se muestra: en ES el oficial de España si existe; los episodios nuevos de D1/Worker (título de YouTube en inglés) se quedan como llegan
  function title(ep) { return (isES() && ES.titles[ep.v]) || ep.t; }
  function code(ep) { return T('sAbbr') + ep.s + ' · E' + ep.e; }
  function prog(v) { return Store.state.progress[v]; }
  function pct(ep) {
    var p = prog(ep.v); if (!p) return 0; if (p.w) return 100;
    var d = p.d || durSec(ep.d); return d ? Math.min(100, Math.round(p.p / d * 100)) : 0;
  }
  function isNew(ep) { return ep.added && Date.now() - ep.added < NEW_DAYS * 864e5; }
  function toast(msg) {
    var t = document.getElementById('toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toast._t); toast._t = setTimeout(function () { t.classList.remove('show'); }, 2200);
  }
  var ICON = {
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor" stroke="none"/></svg>',
    plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>',
    heart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z"/></svg>',
    prev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>',
    next: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>'
  };

  // ---------- datos ----------
  function index() {
    D.byVid = {}; D.byKey = {}; D.bySeason = {};
    D.episodes.sort(function (a, b) { return a.s - b.s || a.e - b.e; });
    D.episodes.forEach(function (ep) {
      D.byVid[ep.v] = ep; D.byKey[ep.s + ':' + ep.e] = ep;
      (D.bySeason[ep.s] = D.bySeason[ep.s] || []).push(ep);
      // la búsqueda entiende los dos idiomas (títulos y temporadas en inglés y, si están cargados, en español)
      ep._q = norm(ep.t + ' ' + (ES && ES.titles[ep.v] || '') + ' s' + ep.s + ' t' + ep.s + ' e' + ep.e + ' ' + ep.s + 'x' + ep.e + ' ' + seasonNameEn(ep.s) + ' ' + (ES && ES.seasons[ep.s] || ''));
    });
  }
  function loadData() {
    return fetch('/data/episodes.json').then(function (r) { return r.json(); }).then(function (j) {
      D.seasons = j.seasons; D.regions = j.regions; D.episodes = j.episodes;
    }).then(loadES).then(index);
  }
  // Traducciones de datos: solo se descargan si el idioma es ES (si falla, se muestra el original en inglés)
  function loadES() {
    if (I18N.lang !== 'es' || ES) return Promise.resolve();
    return fetch('/data/episodes.es.json').then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (j) { ES = j; }).catch(function () {});
  }
  // Episodios nuevos guardados por el Worker mensual en D1 (sin redeploy)
  function loadExtra() {
    return fetch('/api/episodes', { credentials: 'same-origin', redirect: 'manual', headers: { Accept: 'application/json' } })
      .then(function (r) { if (!r.ok || (r.headers.get('Content-Type') || '').indexOf('json') < 0) throw 0; return r.json(); })
      .then(function (j) {
        try { localStorage.setItem('pokereplay-extra', JSON.stringify(j.episodes || [])); } catch (e) {}
        return j.episodes || [];
      }).catch(function () { try { return JSON.parse(localStorage.getItem('pokereplay-extra')) || []; } catch (e) { return []; } })
      .then(function (list) {
        var added = 0;
        list.forEach(function (x) {
          if (D.byVid[x.v]) { D.byVid[x.v].added = x.added; return; }
          D.episodes.push({ s: x.s, e: x.e, t: x.t, v: x.v, d: x.d || '', added: x.added }); added++;
        });
        index(); return added;
      });
  }

  // ---------- componentes ----------
  function card(ep, opts) {
    opts = opts || {};
    var p = pct(ep), pr = prog(ep.v), w = pr && pr.w;
    var badges = (isNew(ep) ? '<span class="badge new">' + T('badgeNew') + '</span>' : '') + (w ? '<span class="badge seen">' + ICON.check + T('badgeSeen') + '</span>' : '');
    return '<article class="card' + (opts.wide ? ' wide' : '') + '">' +
      '<a class="card-link" href="#/watch/' + ep.v + '" aria-label="' + esc(code(ep) + ': ' + title(ep)) + '">' +
      '<div class="thumb"><img loading="lazy" decoding="async" alt="" src="' + thumb(ep.v, opts.wide) + '">' +
      '<span class="play-ov" aria-hidden="true">' + ICON.play + '</span>' +
      (ep.d ? '<span class="dur">' + esc(ep.d) + '</span>' : '') + '<div class="badges">' + badges + '</div>' +
      (p > 0 && p < 100 ? '<span class="bar"><i style="width:' + p + '%"></i></span>' : '') + '</div>' +
      '<div class="meta"><span class="code">' + code(ep) + (opts.remain && pr && pr.d ? ' · ' + T('left', { t: fmt(pr.d - pr.p) }) : '') + '</span>' +
      '<h3>' + esc(title(ep)) + '</h3></div></a>' +
      '<div class="card-actions">' + listBtn('watchlist', ep.v, true) + listBtn('favorites', ep.v, true) + '</div></article>';
  }
  function listBtn(list, v, small) {
    var on = Store.inList(list, v);
    var label = list === 'watchlist' ? T(on ? 'listWatchlistOn' : 'listWatchlist') : T('listFavorite');
    var aria = list === 'watchlist' ? T(on ? 'removeWatchlist' : 'addWatchlist') : T(on ? 'removeFavorite' : 'addFavorite');
    var icon = list === 'watchlist' ? (on ? ICON.check : ICON.plus) : ICON.heart;
    return '<button type="button" class="chip' + (small ? ' sm' : '') + (on ? ' on' : '') + ' ' + list + '" data-list="' + list + '" data-v="' + v + '" aria-pressed="' + on + '" aria-label="' + aria + '" title="' + aria + '">' + icon + (small ? '' : '<span>' + label + '</span>') + '</button>';
  }
  function row(title, eps, opts) {
    if (!eps.length) return '';
    opts = opts || {};
    return '<section class="row"><div class="row-head"><h2>' + esc(title) + '</h2>' + (opts.more ? '<a class="more" href="' + opts.more + '">' + T('seeAll') + '</a>' : '') + '</div>' +
      '<div class="scroller" role="list">' + eps.map(function (ep) { return '<div role="listitem">' + card(ep, opts) + '</div>'; }).join('') + '</div></section>';
  }
  function grid(eps, opts) { return '<div class="grid">' + eps.map(function (ep) { return card(ep, opts); }).join('') + '</div>'; }

  function inProgress() {
    var P = Store.state.progress;
    return Object.keys(P).filter(function (v) { var r = P[v]; return D.byVid[v] && !r.w && r.p > 15; })
      .sort(function (a, b) { return P[b].u - P[a].u; }).map(function (v) { return D.byVid[v]; });
  }
  function nextAfter(ep) { var i = D.episodes.indexOf(ep); return D.episodes[i + 1] || null; }
  function continueTarget() {
    var last = Store.state.last && D.byVid[Store.state.last.v];
    if (!last) return null;
    var p = prog(last.v);
    if (p && p.w) return nextAfter(last) || last;
    return last;
  }
  function currentSeason() {
    var c = continueTarget();
    return c ? c.s : D.episodes[D.episodes.length - 1].s;
  }

  // ---------- vistas ----------
  function viewHome() {
    var c = continueTarget(), html = '';
    if (c) {
      var p = prog(c.v), started = p && p.p > 15 && !p.w;
      html += '<section class="hero"><div class="hero-in">' +
        '<p class="eyebrow">' + T(started ? 'continueWatching' : 'upNext') + '</p>' +
        '<h1>' + esc(title(c)) + '</h1><p class="hero-sub">' + code(c) + ' · ' + esc(seasonName(c.s)) + (started ? T('atTime', { t: fmt(p.p) }) : '') + '</p>' +
        (started ? '<div class="hero-bar"><i style="width:' + pct(c) + '%"></i></div>' : '') +
        '<div class="hero-actions"><a class="btn primary" href="#/watch/' + c.v + '">' + ICON.play + T(started ? 'resume' : 'playNow') + '</a>' + listBtn('watchlist', c.v) + '</div></div>' +
        '<img class="hero-img" alt="" src="' + thumb(c.v, true) + '"></section>';
    } else {
      var first = D.episodes[0];
      html += '<section class="hero welcome"><div class="hero-in"><p class="eyebrow">' + T('welcome') + '</p>' +
        '<h1>' + T('welcomeH') + '</h1><p class="hero-sub">' + T('welcomeSub', { n: D.episodes.length, m: Object.keys(D.bySeason).length }) + '</p>' +
        '<div class="hero-actions"><a class="btn primary" href="#/watch/' + first.v + '">' + ICON.play + T('startEp1') + '</a></div></div>' +
        '<img class="hero-img" alt="" src="' + thumb(first.v, true) + '"></section>';
    }
    var ip = inProgress().filter(function (e) { return !c || e.v !== c.v; }).slice(0, 12);
    html += row(T('keepWatching'), ip, { remain: true });
    var nuevos = D.episodes.filter(isNew);
    html += row(T('newEpisodes'), nuevos);
    html += row(T('listWatchlist'), Store.listItems('watchlist').map(function (v) { return D.byVid[v]; }).filter(Boolean).slice(0, 12), { more: '#/watchlist' });
    var cs = currentSeason(), seps = D.bySeason[cs] || [];
    var startIdx = 0;
    if (c && c.s === cs) startIdx = Math.max(0, seps.indexOf(c) - 1);
    html += row(T('seasonRow', { n: cs, name: seasonName(cs) }), seps.slice(startIdx).concat(seps.slice(0, startIdx)).slice(0, 16), { more: '#/season/' + cs });
    html += '<section class="row"><div class="row-head"><h2>' + T('seasons') + '</h2></div>' + seasonsGrid() + '</section>';
    return html;
  }
  function seasonsGrid() {
    var out = '', nums = Object.keys(D.bySeason).map(Number).sort(function (a, b) { return a - b; });
    var groups = [];
    nums.forEach(function (n) {
      var r = region(n), key = r ? r.id : 'otras';
      var g = groups.find(function (x) { return x.key === key; });
      if (!g) groups.push(g = { key: key, r: r, list: [] });
      g.list.push(n);
    });
    groups.forEach(function (g) {
      out += '<div class="region"><h3>' + (g.r ? esc(regionName(g.r)) + ' <span>' + esc(sagaName(g.r)) + '</span>' : T('otherRegion')) + '</h3><div class="seasons">';
      g.list.forEach(function (n) {
        var eps = D.bySeason[n], seen = eps.filter(function (e) { var p = prog(e.v); return p && p.w; }).length;
        var cover = eps[Math.min(eps.length - 1, 4)].v;
        out += '<a class="season" href="#/season/' + n + '"><img loading="lazy" alt="" src="' + thumb(cover) + '"><span class="s-num">' + T('sAbbr') + n + '</span>' +
          '<span class="s-body"><b>' + esc(seasonName(n)) + '</b><small>' + T('episodes', { n: eps.length }) + (seen ? ' · ' + T('watchedN', { n: seen }) : '') + '</small>' +
          '<span class="s-bar"><i style="width:' + Math.round(seen / eps.length * 100) + '%"></i></span></span></a>';
      });
      out += '</div></div>';
    });
    return out;
  }
  function viewSeason(n) {
    var eps = D.bySeason[n];
    if (!eps) return viewNotFound();
    var nums = Object.keys(D.bySeason).map(Number).sort(function (a, b) { return a - b; }), i = nums.indexOf(n), r = region(n);
    var seen = eps.filter(function (e) { var p = prog(e.v); return p && p.w; }).length;
    return '<div class="page-head"><p class="eyebrow">' + (r ? esc(regionName(r) + ' · ' + sagaName(r)) : T('season')) + '</p><h1>' + esc(T('seasonH', { n: n, name: seasonName(n) })) + '</h1>' +
      '<p class="muted">' + T('episodes', { n: eps.length }) + ' · ' + T('watchedN', { n: seen }) + '</p><div class="pager">' +
      (i > 0 ? '<a class="btn ghost" href="#/season/' + nums[i - 1] + '">' + ICON.prev + T('sAbbr') + nums[i - 1] + '</a>' : '') +
      (i < nums.length - 1 ? '<a class="btn ghost" href="#/season/' + nums[i + 1] + '">' + T('sAbbr') + nums[i + 1] + ICON.next + '</a>' : '') + '</div></div>' + grid(eps);
  }
  function viewSearch(q) {
    var words = norm(q).split(/\s+/).filter(Boolean);
    var res = words.length ? D.episodes.filter(function (ep) { return words.every(function (w) { return ep._q.indexOf(w) >= 0; }); }) : [];
    return '<div class="page-head"><p class="eyebrow">' + T('search') + '</p><h1>“' + esc(q) + '”</h1><p class="muted">' + T('results', { n: res.length }) + '</p></div>' +
      (res.length ? grid(res.slice(0, 120)) : '<p class="empty">' + T('noResults') + '</p>');
  }
  function viewList(list) {
    var ttl = list === 'watchlist' ? T('listWatchlist') : T('favorites');
    var eps = Store.listItems(list).map(function (v) { return D.byVid[v]; }).filter(Boolean);
    return '<div class="page-head"><p class="eyebrow">' + T('library') + '</p><h1>' + ttl + '</h1><p class="muted">' + T('episodes', { n: eps.length }) + ' · ' + T('synced') + '</p></div>' +
      (eps.length ? grid(eps) : '<p class="empty">' + T(list === 'watchlist' ? 'emptyWatchlist' : 'emptyFavorites') + '</p>');
  }
  function viewNotFound() { return '<div class="page-head"><h1>' + T('notFound') + '</h1><p><a class="btn" href="#/">' + T('backHome') + '</a></p></div>'; }

  function viewWatch(ep) {
    var list = D.bySeason[ep.s], i = list.indexOf(ep), prev = D.episodes[D.episodes.indexOf(ep) - 1], next = nextAfter(ep);
    var p = prog(ep.v), auto = localStorage.getItem('pokereplay-autonext') !== '0';
    return '<div class="watch"><div class="player-col"><div class="player-wrap"><div id="player"></div></div>' +
      '<div class="w-info"><p class="eyebrow"><a href="#/season/' + ep.s + '">' + esc(T('seasonRow', { n: ep.s, name: seasonName(ep.s) })) + '</a></p>' +
      '<h1>' + esc(ep.e + '. ' + title(ep)) + '</h1>' +
      '<p class="muted" id="resumeInfo">' + (p && p.p > 15 && !p.w ? T('resuming', { t: fmt(p.p) }) : (p && p.w ? T('watchedThis') : (ep.d ? T('duration', { d: ep.d }) : ''))) + '</p>' +
      '<div class="w-actions">' +
      (prev ? '<a class="btn ghost" href="#/watch/' + prev.v + '" aria-label="' + T('prevAria') + '">' + ICON.prev + T('prev') + '</a>' : '') +
      (next ? '<a class="btn ghost" href="#/watch/' + next.v + '" aria-label="' + T('nextAria') + '">' + T('next') + ICON.next + '</a>' : '') +
      listBtn('watchlist', ep.v) + listBtn('favorites', ep.v) +
      '<button type="button" class="chip" id="markSeen" aria-pressed="' + !!(p && p.w) + '">' + ICON.check + '<span>' + T(p && p.w ? 'watched' : 'markWatched') + '</span></button>' +
      '<label class="switch"><input type="checkbox" id="autoNext"' + (auto ? ' checked' : '') + '><span></span>' + T('autoNext') + '</label></div>' +
      '<p class="kbd-help muted">' + T('shortcuts') + '</p></div></div>' +
      '<aside class="up-next" aria-label="' + T('seasonEpisodes') + '"><h2>' + T('season') + ' ' + ep.s + '</h2><ol>' +
      list.map(function (x) {
        var px = pct(x);
        return '<li' + (x === ep ? ' class="cur" aria-current="true"' : '') + '><a href="#/watch/' + x.v + '"><span class="mini"><img loading="lazy" alt="" src="' + thumb(x.v) + '">' +
          (px > 0 ? '<span class="bar"><i style="width:' + px + '%"></i></span>' : '') + '</span><span><small>E' + x.e + (isNew(x) ? ' · <b class="new-t">' + T('badgeNew') + '</b>' : '') + '</small>' + esc(title(x)) + '</span></a></li>';
      }).join('') + '</ol></aside></div>';
  }

  // ---------- reproductor (youtube-nocookie + IFrame API) ----------
  function loadYT() {
    if (ytReady) return ytReady;
    ytReady = new Promise(function (res, rej) {
      if (window.YT && window.YT.Player) return res();
      window.onYouTubeIframeAPIReady = res;
      var s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.onerror = rej; document.head.appendChild(s);
    });
    return ytReady;
  }
  function savePos(final) {
    if (!player || !playerVid || !player.getCurrentTime) return;
    var t = player.getCurrentTime() || 0, d = player.getDuration() || 0, cur = prog(playerVid);
    if (!played || t < 1) return; // no pisar el progreso si el vídeo no llegó a reproducirse
    var w = (cur && cur.w) || (d > 0 && t / d > 0.92);
    Store.setProgress(playerVid, t, d, w);
  }
  function destroyPlayer() {
    clearInterval(saveTick); saveTick = null;
    if (player) { try { savePos(true); player.destroy(); } catch (e) {} }
    player = null; playerVid = null; played = false;
  }
  function mountPlayer(ep) {
    var p = prog(ep.v), start = p && !p.w && p.p > 15 && (!p.d || p.p < p.d - 20) ? Math.floor(p.p) : 0;
    Store.setLast(ep.v); Store.schedule(1500);
    loadYT().then(function () {
      if (location.hash !== '#/watch/' + ep.v) return;
      playerVid = ep.v;
      player = new YT.Player('player', {
        host: 'https://www.youtube-nocookie.com', videoId: ep.v,
        playerVars: { autoplay: 1, start: start, rel: 0, modestbranding: 1, playsinline: 1, hl: 'es', origin: location.origin },
        events: {
          onStateChange: function (e) {
            if (e.data === 1) played = true;
            if (e.data === 1 && !saveTick) { var ticks = 0; saveTick = setInterval(function () { savePos(); if (++ticks % 3 === 0) Store.schedule(100); }, 5000); }
            if (e.data === 2) { savePos(); Store.schedule(500); }
            if (e.data === 0) {
              Store.setProgress(ep.v, 0, player.getDuration(), true); Store.schedule(300);
              var n = nextAfter(ep);
              if (n && document.getElementById('autoNext') && document.getElementById('autoNext').checked) { toast(T('toastUpNext', { t: title(n) })); setTimeout(function () { location.hash = '#/watch/' + n.v; }, 1200); }
            }
          },
          onError: function () { var i = document.getElementById('resumeInfo'); if (i) i.innerHTML = T('videoUnavailable', { v: ep.v }); }
        }
      });
    }).catch(function () {
      document.getElementById('player').outerHTML = '<div class="player-fallback"><p>' + T('playerFail') + '</p></div>';
    });
  }

  // ---------- enrutado por hash ----------
  function setNav(name) {
    document.querySelectorAll('[data-nav]').forEach(function (a) {
      if (a.dataset.nav === name) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
  }
  var lastRoute = '';
  function render(soft) {
    var h = decodeURIComponent(location.hash.replace(/^#\/?/, '')), m, html, pageTitle = 'PokéReplay', navName = '';
    if (!soft || !/^watch\//.test(h)) destroyPlayer();
    if ((m = h.match(/^watch\/([A-Za-z0-9_-]{11})$/)) && D.byVid[m[1]]) {
      var ep = D.byVid[m[1]];
      if (soft && playerVid === ep.v) return; // no recargar el vídeo por cambios de datos
      destroyPlayer(); html = viewWatch(ep); pageTitle = title(ep) + ' · PokéReplay';
    } else if ((m = h.match(/^season\/(\d+)$/))) { html = viewSeason(+m[1]); pageTitle = T('season') + ' ' + m[1] + ' · PokéReplay'; }
    else if ((m = h.match(/^search\/(.*)$/))) { html = viewSearch(m[1]); pageTitle = T('search') + ' · PokéReplay'; }
    else if (h === 'watchlist') { html = viewList('watchlist'); navName = 'watchlist'; pageTitle = T('listWatchlist') + ' · PokéReplay'; }
    else if (h === 'favorites') { html = viewList('favorites'); navName = 'favorites'; pageTitle = T('favorites') + ' · PokéReplay'; }
    else if (h === '' ) { html = viewHome(); navName = 'home'; }
    else html = viewNotFound();
    var scrollY = window.scrollY;
    $main.innerHTML = html; document.title = pageTitle; setNav(navName);
    if (soft) window.scrollTo(0, scrollY);
    else { window.scrollTo(0, 0); if (lastRoute) $main.focus({ preventScroll: true }); }
    lastRoute = h;
    var w = h.match(/^watch\/([A-Za-z0-9_-]{11})$/);
    if (w && D.byVid[w[1]] && !player) mountPlayer(D.byVid[w[1]]);
    $main.classList.remove('enter'); void $main.offsetWidth; if (!soft) $main.classList.add('enter');
  }

  // ---------- eventos ----------
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-list]');
    if (b) {
      e.preventDefault();
      var on = Store.toggleList(b.dataset.list, b.dataset.v);
      toast(T(b.dataset.list === 'watchlist' ? (on ? 'toastAddWatchlist' : 'toastRemoveWatchlist') : (on ? 'toastAddFavorite' : 'toastRemoveFavorite')));
      return;
    }
    if (e.target.closest('#markSeen')) {
      var v = playerVid || (location.hash.match(/watch\/(.{11})/) || [])[1], p = prog(v);
      Store.setProgress(v, p ? p.p : 0, p ? p.d : 0, !(p && p.w)); Store.schedule(300); render(true);
    }
  });
  document.addEventListener('change', function (e) {
    if (e.target.id === 'autoNext') try { localStorage.setItem('pokereplay-autonext', e.target.checked ? '1' : '0'); } catch (x) {}
  });
  var q = document.getElementById('q');
  document.getElementById('searchForm').addEventListener('submit', function (e) { e.preventDefault(); if (q.value.trim()) location.hash = '#/search/' + encodeURIComponent(q.value.trim()); });
  var qt; q.addEventListener('input', function () {
    clearTimeout(qt); qt = setTimeout(function () {
      if (q.value.trim().length >= 2) history.replaceState(null, '', '#/search/' + encodeURIComponent(q.value.trim())), render();
      else if (!q.value.trim() && /^#\/search/.test(location.hash)) location.hash = '#/';
    }, 220);
  });
  document.addEventListener('keydown', function (e) {
    var tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || e.metaKey || e.ctrlKey || e.altKey) { if (e.key === 'Escape') q.blur(); return; }
    if (e.key === '/') { e.preventDefault(); q.focus(); q.select(); return; }
    if (!player || !player.getPlayerState) return;
    var ep = D.byVid[playerVid];
    if (e.key === 'k' || e.key === ' ') { e.preventDefault(); player.getPlayerState() === 1 ? player.pauseVideo() : player.playVideo(); }
    else if (e.key === 'j') player.seekTo(Math.max(0, player.getCurrentTime() - 10), true);
    else if (e.key === 'l') player.seekTo(player.getCurrentTime() + 10, true);
    else if (e.key === 'n' && nextAfter(ep)) location.hash = '#/watch/' + nextAfter(ep).v;
    else if (e.key === 'p') { var pv = D.episodes[D.episodes.indexOf(ep) - 1]; if (pv) location.hash = '#/watch/' + pv.v; }
  });
  document.getElementById('themeBtn').addEventListener('click', function () {
    var t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = t;
    document.querySelector('meta[name=theme-color]').content = t === 'dark' ? '#0f1117' : '#f6f7fb';
    try { localStorage.setItem('pokereplay-theme', t); } catch (e) {}
  });
  window.addEventListener('hashchange', function () { render(); });
  window.addEventListener('pagehide', function () { savePos(true); });

  function updateSync() {
    var el = document.getElementById('sync'); el.dataset.s = Store.status; el.title = T('sync_' + Store.status);
    el.querySelector('.sr').textContent = el.title;
  }
  function updateWho() { var who = document.getElementById('who'); who.textContent = Store.account ? T('signedIn', { e: Store.account }) : ''; }
  Store.on(function (what) {
    if (what === 'status') updateSync();
    if (what === 'status' || what === 'account') updateWho();
    if (what === 'account' && $main.innerHTML) { destroyPlayer(); render(true); }
    if (what === 'remote' || what === 'lists') render(true);
  });

  // ---------- idioma (EN / ES) ----------
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-lang]');
    if (b && b.dataset.lang !== I18N.lang) I18N.setLang(b.dataset.lang);
  });
  I18N.on(function () {
    loadES().then(function () {
      index(); updateSync(); updateWho();
      if (!D.episodes.length) return;
      var m = location.hash.match(/^#\/watch\/([A-Za-z0-9_-]{11})$/);
      if (m && playerVid === m[1] && D.byVid[m[1]]) { // con el vídeo en marcha: cambia solo los textos, sin recargar el reproductor
        var ep = D.byVid[m[1]], tmp = document.createElement('div'); tmp.innerHTML = viewWatch(ep);
        ['.w-info', '.up-next'].forEach(function (sel) { var o = $main.querySelector(sel), n = tmp.querySelector(sel); if (o && n) o.replaceWith(n); });
        document.title = title(ep) + ' · PokéReplay';
      } else render(true);
    });
  });

  // ---------- arranque ----------
  loadData().then(function () { return Store.init(D.byKey); }).then(function (migrated) {
    render();
    if (migrated) toast(T('toastImported', { n: migrated }));
    Store.sync();
    loadExtra().then(function (n) { if (n) render(true); });
  }).catch(function () { $main.innerHTML = '<p class="empty">' + T('loadFail') + '</p>'; });

  if ('serviceWorker' in navigator && location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1') {
    if ('serviceWorker' in navigator) window.addEventListener('load', function () { navigator.serviceWorker.register('/sw.js').catch(function () {}); });
  }
  window.PRApp = { data: D, render: render };
})();
