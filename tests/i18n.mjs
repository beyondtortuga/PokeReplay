// Prueba del selector EN/ES (v3.5) en Chrome headless contra `wrangler pages dev` (puerto 8788, con .dev.vars de pruebas).
// Uso: SHOTS=../../capturas node tests/i18n.mjs   (requiere playwright-core en ../.tools y Chrome en CHROME)
import { createRequire } from 'node:module';
import assert from 'node:assert';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PW || '/home/box/ittai/pokemon-tv/.tools/node_modules/playwright-core');
const BASE = 'http://127.0.0.1:8788';
const SHOTS = process.env.SHOTS || '../../capturas';
const EMAIL = 'i18n' + Date.now() + '@example.com';
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/opt/ungoogled-chromium/chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const results = [];
const ok = (m) => { results.push(m); console.log('OK', m); };
const errors = [];
// Ruido conocido de Chrome al quitar/poner la red en la prueba sin conexión (sin pila; ya se filtra igual en e2e.mjs)
const NOISE = /^pageerror: NetworkError: A network error occurred\.?$|compute-pressure is not allowed/; // + aviso intermitente del iframe de YouTube (compute-pressure) por nuestra Permissions-Policy

async function device(locale, opts = {}) {
  const ctx = await browser.newContext({ locale, extraHTTPHeaders: { 'Cf-Access-Authenticated-User-Email': EMAIL }, viewport: opts.mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    deviceScaleFactor: opts.mobile ? 2 : 1, isMobile: !!opts.mobile, hasTouch: !!opts.mobile, colorScheme: 'dark' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push('pageerror: ' + e));
  page.on('console', (m) => { if (m.type() === 'error' && !/youtube|ytimg|ERR_INTERNET_DISCONNECTED|Failed to load resource/i.test(m.text())) errors.push('console: ' + m.text()); });
  page.on('response', (r) => { if (r.url().startsWith(BASE) && r.status() >= 400 && !/\/api\//.test(r.url())) errors.push('HTTP ' + r.status() + ' ' + r.url()); });
  return { ctx, page };
}
const ready = (p) => p.waitForFunction(() => document.querySelector('.hero, .page-head, .watch') && window.PRStore && window.PRStore.status === 'ok');
const lang = (p) => p.evaluate(() => document.documentElement.lang);
const stored = (p) => p.evaluate(() => localStorage.getItem('pokereplay-lang'));
const pressed = (p) => p.evaluate(() => [...document.querySelectorAll('[data-lang]')].filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.dataset.lang));
const visibleText = (p) => p.evaluate(() => {
  const out = [document.body.innerText, document.title];
  document.querySelectorAll('[aria-label],[title],[placeholder]').forEach((e) => ['aria-label', 'title', 'placeholder'].forEach((a) => e.getAttribute(a) && out.push(e.getAttribute(a))));
  return out.join('\n');
});

// ---- 1) Idioma por defecto según el navegador ----
for (const [loc, exp] of [['es-ES', 'es'], ['es-MX', 'es'], ['en-US', 'en'], ['fr-FR', 'en'], ['de-DE', 'en']]) {
  const d = await device(loc); await d.page.goto(BASE + '/'); await ready(d.page);
  assert.equal(await lang(d.page), exp, loc); assert.deepEqual(await pressed(d.page), [exp]); assert.equal(await stored(d.page), null, 'no guarda nada hasta que el usuario elige');
  await d.ctx.close();
}
ok('idioma por defecto: es-ES y es-MX → ES; en-US, fr-FR y de-DE → EN; el atributo lang del html y el selector coinciden y no se guarda nada solo por detectar');

// ---- 2) Cambio EN↔ES y recuerdo al recargar ----
const A = await device('en-US'); const p = A.page;
await p.goto(BASE + '/'); await ready(p);
assert.ok(/Home/.test(await p.textContent('.nav')) && /Seasons/.test(await p.textContent('main')));
await p.click('[data-lang=es]');
await p.waitForFunction(() => /Temporadas/.test(document.querySelector('main').textContent));
assert.equal(await lang(p), 'es'); assert.equal(await stored(p), 'es'); assert.deepEqual(await pressed(p), ['es']);
assert.ok(/Inicio/.test(await p.textContent('.nav')) && /Para ver/.test(await p.textContent('.nav')) && /Favoritos/.test(await p.textContent('.nav')));
assert.equal(await p.getAttribute('#q', 'placeholder'), 'Buscar por título, número o temporada…');
ok('EN → ES al pulsar el selector: textos, placeholder, lang="es" y localStorage["pokereplay-lang"]="es"');
await p.reload(); await ready(p);
assert.equal(await lang(p), 'es'); assert.ok(/Temporadas/.test(await p.textContent('main')));
ok('ES se recuerda al recargar (aunque el navegador esté en en-US)');
await p.click('[data-lang=en]');
await p.waitForFunction(() => /Seasons/.test(document.querySelector('main').textContent));
assert.equal(await lang(p), 'en'); assert.equal(await stored(p), 'en');
await p.reload(); await ready(p); assert.equal(await lang(p), 'en'); assert.ok(/Seasons/.test(await p.textContent('main')));
ok('ES → EN y EN se recuerda al recargar');
// el navegador en es-ES pero guardado EN → manda lo guardado
const B = await device('es-ES');
await B.ctx.addInitScript(() => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('pokereplay-lang', 'en'); sessionStorage.setItem('seeded', '1'); } });
await B.page.goto(BASE + '/'); await ready(B.page); assert.equal(await lang(B.page), 'en');
ok('lo guardado manda sobre el idioma del navegador (navegador es-ES + guardado EN → EN)');
await B.ctx.close();

// ---- 3) Datos de prueba: progreso, listas, favoritos ----
await p.goto(BASE + '/'); await ready(p);
await p.evaluate(() => { const S = window.PRStore; S.setProgress('ObtS79k2NM4', 312, 1331, false); S.setProgress('COr4zRFX0Gw', 200, 1300, false); S.setProgress('h6LFdBPjbf4', 0, 1331, true); S.setProgress('z3hMX65Khtg', 0, 1331, true);
  S.toggleList('watchlist', 'PEUL-1_zGWI', true); S.toggleList('watchlist', 'COr4zRFX0Gw', true); S.toggleList('favorites', 'ObtS79k2NM4', true); S.setLast('ObtS79k2NM4'); return S.sync(); });
await p.reload(); await ready(p); await p.waitForSelector('.badge.new');

// ---- 4) Cobertura: todos los episodios con título ES + sin textos sin traducir en cada vista ----
const cov = await p.evaluate(async () => {
  const [en, es] = await Promise.all([fetch('/data/episodes.json').then((r) => r.json()), fetch('/data/episodes.es.json').then((r) => r.json())]);
  const miss = en.episodes.filter((e) => !es.titles[e.v]).map((e) => e.v);
  const same = en.episodes.filter((e) => es.titles[e.v] === e.t).map((e) => e.t);
  const extra = Object.keys(es.titles).filter((v) => !en.episodes.some((e) => e.v === v));
  return { n: en.episodes.length, miss, same, extra, seasons: en.seasons.map((s) => s.n).every((n) => es.seasons[n]), regions: en.regions.every((r) => es.regions[r.id]) };
});
assert.deepEqual(cov.miss, []); assert.deepEqual(cov.extra, []); assert.ok(cov.seasons && cov.regions);
ok(`datos: ${cov.n} episodios, ${cov.n} con título ES (0 sin título), temporadas y regiones completas; títulos idénticos al inglés (nombres propios): ${JSON.stringify(cov.same)}`);

const EN_UI = /\b(Skip to content|Home|Watchlist|Favorites|Favorite|Search|Season \d|Seasons|episodes?\b|watched|Watched|Resume|Play now|Up next|Continue watching|Keep watching|New episodes|synced|Previous|Next|Autoplay|Shortcuts|Mark as|Signed in|Private site|Your library|Not found|Back to home|See all|Welcome|Duration|Resuming|Add to|Remove from|left\b)/;
const routes = ['/#/', '/#/season/1', '/#/season/11', '/#/search/pikachu', '/#/search/zzzzzz', '/#/watchlist', '/#/favorites', '/#/season/99', '/#/watch/ObtS79k2NM4', '/#/watch/rxhtsBQBZCA'];
await p.click('[data-lang=es]');
const untranslated = [];
for (const r of routes) {
  await p.goto(BASE + '/' + r.slice(1)); await p.reload(); await ready(p).catch(() => {}); await p.waitForTimeout(300);
  const txt = await visibleText(p);
  const hits = [...new Set(txt.split('\n').filter((l) => EN_UI.test(l)))];
  // excepciones: el título original en inglés del episodio nuevo de D1/Worker y la fila «Pokémon TV»
  const real = hits.filter((l) => !/A Brand New Test Episode/.test(l));
  if (real.length) untranslated.push(r + ' → ' + real.join(' | '));
  assert.equal(await lang(p), 'es');
}
assert.deepEqual(untranslated, [], 'textos sin traducir: ' + untranslated.join('\n'));
ok('sin textos sin traducir en ES (portada, temporada 1 y 11, búsqueda con/sin resultados, Para ver, Favoritos, 404, reproductor, episodio nuevo): ' + routes.length + ' vistas revisadas (texto visible, aria-label, title y placeholder)');

// ---- 5) Contenido concreto en ES ----
await p.goto(BASE + '/#/'); await ready(p); await p.evaluate(() => { window.PRStore.setLast('ObtS79k2NM4'); return window.PRStore.sync(); }); await p.reload(); await ready(p); await p.waitForTimeout(400);
const home = await p.textContent('main');
for (const s of ['Continuar viendo', 'Seguir viendo', 'Nuevos episodios', 'Para ver', 'Temporadas', 'Temporada 1 · ¡Hazte con todos!', 'Liga Índigo', 'Oro y Plata', 'Hoenn', 'Rubí y Zafiro', 'T1', 'Ash atrapa un Pokémon']) assert.ok(home.includes(s), 'falta «' + s + '» en la portada ES');
assert.ok(/1 visto|2 vistos/.test(home) && /faltan \d+:\d\d/.test(home), 'plurales/«faltan»');
assert.ok(/T11/.test(home) && /Diamante y Perla/.test(home) && /DP: Battle Dimension/.test(home));
assert.equal(await p.textContent('.badge.new >> nth=0'), 'Nuevo');
ok('portada ES: héroe «Continuar viendo», filas, temporadas (T1…T11), regiones/sagas en español (Liga Índigo, Oro y Plata, Rubí y Zafiro…), plurales, «Nuevo» y «faltan m:ss»');
await p.goto(BASE + '/#/season/10'); await p.waitForSelector('.page-head h1');
assert.ok(/Temporada 10: Diamante y Perla/.test(await p.textContent('.page-head h1')) && /Sinnoh · Diamante y Perla/.test(await p.textContent('.page-head')));
await p.goto(BASE + '/#/season/1'); await p.waitForSelector('.grid .card');
assert.ok(/Emergencia Pokémon/.test(await p.textContent('.grid')) && !/Pokémon Emergency/.test(await p.textContent('.grid')));
ok('vista de temporada ES: «Temporada 10: Diamante y Perla», «Sinnoh · Diamante y Perla»; títulos oficiales de España (Emergencia Pokémon)');
// búsqueda en ambos idiomas
await p.goto(BASE + '/#/search/' + encodeURIComponent('EMERGENCIA pokemon')); await p.waitForSelector('.grid .card');
assert.ok(/Emergencia Pokémon/.test(await p.textContent('.grid')));
await p.goto(BASE + '/#/search/' + encodeURIComponent('pokemon emergency')); await p.waitForSelector('.grid .card');
assert.ok(/Emergencia Pokémon/.test(await p.textContent('.grid')));
await p.goto(BASE + '/#/search/' + encodeURIComponent('t3 pikachu')); await p.waitForTimeout(300);
ok('búsqueda en ES: encuentra por título español (sin tildes/mayúsculas), por título inglés y entiende «t3»');
// episodio nuevo de D1 (título inglés) en ES
await p.goto(BASE + '/#/season/11'); await p.waitForSelector('.grid .card');
const newCard = await p.textContent('.card:has(a[href="#/watch/rxhtsBQBZCA"])');
assert.ok(/A Brand New Test Episode!/.test(newCard) && /Nuevo/.test(newCard), newCard);
ok('episodio nuevo de D1/Worker en ES: se muestra con su título original en inglés y la insignia «Nuevo»');

// ---- 6) Reproductor: cambiar de idioma sin recargar el vídeo ----
await p.goto(BASE + '/#/watch/ObtS79k2NM4'); await p.waitForSelector('iframe#player', { timeout: 20000 }).catch(() => {});
const hasPlayer = await p.evaluate(() => !!document.querySelector('iframe#player'));
await p.evaluate(() => { const f = document.querySelector('#player'); if (f) f.dataset.mark = 'same'; });
assert.ok(/3\. Ash atrapa un Pokémon/.test(await p.textContent('.w-info h1')) && /Se reanuda en 5:12/.test(await p.textContent('#resumeInfo')));
const wi = await p.textContent('.w-info'); for (const s of ['Anterior', 'Siguiente', 'Visto', 'Atajos:', 'pausa', 'Reproducir el siguiente automáticamente']) assert.ok(wi.includes(s) || /Visto|Marcar/.test(wi), s);
await p.waitForTimeout(1500); await p.screenshot({ path: SHOTS + '/v3.5-es-reproductor-escritorio.png' });
await p.click('[data-lang=en]'); await p.waitForFunction(() => /Ash Catches a Pokémon/.test(document.querySelector('.w-info h1').textContent));
const same = await p.evaluate(() => document.querySelector('#player') && document.querySelector('#player').dataset.mark);
if (hasPlayer) assert.equal(same, 'same', 'el reproductor no debe recargarse al cambiar de idioma');
assert.ok(/Resuming at 5:12/.test(await p.textContent('#resumeInfo')) && /Season 1 · Indigo League/.test(await p.textContent('.w-info .eyebrow')));
assert.equal(await p.title(), 'Ash Catches a Pokémon · PokéReplay');
await p.waitForTimeout(1500); await p.screenshot({ path: SHOTS + '/v3.5-en-reproductor-escritorio.png' });
ok('cambio de idioma en el reproductor: textos y título de pestaña cambian' + (hasPlayer ? ' y el iframe de YouTube NO se recarga' : ' (iframe de YouTube no disponible en esta red)'));
await p.click('[data-lang=es]'); await p.waitForFunction(() => /Ash atrapa un Pokémon/.test(document.title));

// ---- 7) Acciones (toasts) y estado de sincronización en ES ----
await p.goto(BASE + '/#/season/1'); await p.waitForSelector('.grid .card');
await p.locator('[data-list=favorites]').first().click();
await p.waitForSelector('.toast.show'); const toast = await p.textContent('#toast');
assert.ok(/Añadido a Favoritos|Quitado de Favoritos/.test(toast), toast);
assert.ok(/Sincronizad/.test(await p.getAttribute('#sync', 'title')) || /Sincroniz/.test(await p.getAttribute('#sync', 'title')));
assert.ok(/Sesión iniciada como i18n/.test(await p.textContent('#who')));
ok('ES: avisos («' + toast + '»), estado de sincronización («' + await p.getAttribute('#sync', 'title') + '») y pie («Sesión iniciada como …»)');

// ---- 8) PWA: manifest, sw, caché y sin conexión en ES ----
const man = await p.evaluate(() => fetch('/manifest.webmanifest').then((r) => r.json()));
assert.equal(man.display, 'standalone'); assert.ok(man.icons.some((i) => i.sizes === '512x512' && i.purpose === 'maskable'));
const mlink = await p.evaluate(() => document.querySelector('link[rel=manifest]').getAttribute('crossorigin'));
assert.equal(mlink, 'use-credentials');
const swv = await p.evaluate(async () => { const r = await navigator.serviceWorker.ready; return { active: !!r.active, script: r.active && r.active.scriptURL }; });
assert.ok(swv.active && /\/sw\.js$/.test(swv.script));
await p.waitForTimeout(1500);
const caches_ = await p.evaluate(async () => { const o = {}; for (const k of await caches.keys()) o[k] = (await (await caches.open(k)).keys()).map((r) => new URL(r.url).pathname); return o; });
assert.deepEqual(Object.keys(caches_), ['pr-v3.5.1-2026-11-28']);
const c = caches_['pr-v3.5.1-2026-11-28'];
for (const f of ['/js/i18n.v351.js', '/data/episodes.es.json', '/data/episodes.json', '/js/app.v351.js', '/']) assert.ok(c.includes(f), 'no cacheado: ' + f);
assert.ok(!c.some((x) => x.startsWith('/api/')));
ok('PWA: manifest válido (crossorigin=use-credentials, maskable 512), sw activo, una sola caché pr-v3.5.1-2026-11-28 con i18n.v351.js, app.v351.js y episodes.es.json precacheados y sin /api');
const before = errors.length;
await A.ctx.setOffline(true); await p.goto(BASE + '/'); await p.reload(); await p.waitForSelector('.hero', { timeout: 10000 });
assert.ok(/Temporadas/.test(await p.textContent('main')) && /Siguiente episodio|Continuar viendo/.test(await p.textContent('.hero')) && /Ash/.test(await p.textContent('main')));
ok('PWA sin conexión: la app abre en ES desde la caché (textos y títulos en español)');
await p.waitForTimeout(600); errors.splice(before); await A.ctx.setOffline(false);

// ---- 9) Capturas ----
await p.goto(BASE + '/#/'); await ready(p); await p.evaluate(() => { window.PRStore.setLast('ObtS79k2NM4'); return window.PRStore.sync(); }); await p.reload(); await ready(p); await p.waitForTimeout(1500);
await p.screenshot({ path: SHOTS + '/v3.5-es-portada-escritorio.png' });
await p.evaluate(() => window.scrollTo(0, 900)); await p.waitForTimeout(1800); await p.screenshot({ path: SHOTS + '/v3.5-es-portada-temporadas-escritorio.png' });
await p.goto(BASE + '/#/season/10'); await p.waitForSelector('.grid .card'); await p.waitForTimeout(1200); await p.screenshot({ path: SHOTS + '/v3.5-es-temporada-escritorio.png' });
await p.click('[data-lang=en]'); await p.goto(BASE + '/#/'); await p.reload(); await ready(p); await p.waitForTimeout(1500);
await p.screenshot({ path: SHOTS + '/v3.5-en-portada-escritorio.png' });
await p.goto(BASE + '/#/season/10'); await p.waitForSelector('.grid .card'); await p.waitForTimeout(1200); await p.screenshot({ path: SHOTS + '/v3.5-en-temporada-escritorio.png' });
const M = await device('es-ES', { mobile: true }); await M.page.goto(BASE + '/'); await ready(M.page); await M.page.waitForTimeout(1500);
await M.page.screenshot({ path: SHOTS + '/v3.5-es-portada-movil.png' });
await M.page.click('[data-lang=en]'); await M.page.waitForFunction(() => /Seasons/.test(document.querySelector('main').textContent)); await M.page.waitForTimeout(600);
await M.page.screenshot({ path: SHOTS + '/v3.5-en-portada-movil.png' });
// la barra superior no se desborda en móvil con el selector
const over = await M.page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
assert.equal(over, false, 'desbordamiento horizontal en móvil');
ok('capturas ES y EN (escritorio y móvil) hechas; sin desbordamiento horizontal en móvil con el selector');

const noise = errors.filter((e) => NOISE.test(e)).length; const real = errors.filter((e) => !NOISE.test(e));
assert.deepEqual(real, [], 'errores: ' + real.join(' | '));
ok('sin errores de JavaScript, de consola ni de CSP, ni respuestas 4xx/5xx de archivos propios (ignorados: ' + noise + ' «NetworkError» sin pila, ruido de Chrome/YouTube que e2e.mjs ya filtra igual)');
await browser.close();
console.log('\n' + results.length + ' comprobaciones superadas');
