/* PokéReplay v3.5.1 · service worker
   - Los JS/CSS versionados (app.v351.js, etc.) evitan que un service worker antiguo sirva JS viejo con el HTML nuevo (caché primero + ignoreSearch).
   - Precachea la app (HTML, CSS, JS, datos, iconos) para abrirla sin conexión.
   - NUNCA intercepta /api/ ni /cdn-cgi/ (Cloudflare Access) ni otros dominios (YouTube).
   - Navegaciones: red primero (así Cloudflare Access puede redirigir al login); si no hay red, index.html cacheado.
   - Solo guarda respuestas 200 del propio origen que no vengan de una redirección (evita cachear la pantalla de login). */
var VERSION = 'pr-v3.5.1-2026-11-28';
var SHELL = ['/', '/index.html', '/css/app.v351.css', '/js/theme.js', '/js/i18n.v351.js', '/js/store.js', '/js/app.v351.js', '/data/episodes.json', '/data/episodes.es.json',
  '/manifest.webmanifest', '/icons/icon.svg', '/icons/icon-192.png', '/icons/icon-512.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) {
    return Promise.all(SHELL.map(function (u) {
      return fetch(u, { credentials: 'same-origin', redirect: 'manual' }).then(function (r) {
        if (r.ok && r.type === 'basic' && !r.redirected) return c.put(u, r);
      }).catch(function () {});
    }));
  }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
function cacheable(r) { return r && r.ok && r.type === 'basic' && !r.redirected; }
self.addEventListener('fetch', function (e) {
  var req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.indexOf('/api/') === 0 || url.pathname.indexOf('/cdn-cgi/') === 0) return;
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).catch(function () { return caches.match('/index.html').then(function (r) { return r || caches.match('/'); }); }));
    return;
  }
  // Recursos: devuelve caché al instante y actualiza en segundo plano
  e.respondWith(caches.open(VERSION).then(function (c) {
    return c.match(req, { ignoreSearch: true }).then(function (hit) {
      var net = fetch(req).then(function (r) { if (cacheable(r)) c.put(req, r.clone()); return r; }).catch(function () { return hit || Response.error(); });
      return hit || net;
    });
  }));
});
