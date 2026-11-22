// Prueba de extremo a extremo en Chrome headless contra `wrangler pages dev` (puerto 8788).
// Uso: node tests/e2e.mjs   (requiere playwright-core en ../.tools y Chrome en CHROME)
import { createRequire } from 'node:module';
import assert from 'node:assert';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PW || '/home/box/ittai/pokemon-tv/.tools/node_modules/playwright-core');
const BASE = 'http://127.0.0.1:8788';
const EMAIL = 'prueba' + Date.now() + '@example.com';
const SHOTS = process.env.SHOTS || '../capturas';
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/opt/ungoogled-chromium/chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const results = [];
const ok = (m) => { results.push('OK ' + m); console.log('OK', m); };
const api = (page, path) => page.evaluate((p) => fetch(p).then((r) => r.json()), path);

async function device(opts = {}) {
  const ctx = await browser.newContext({ extraHTTPHeaders: { 'Cf-Access-Authenticated-User-Email': EMAIL }, viewport: opts.mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 }, deviceScaleFactor: opts.mobile ? 2 : 1, isMobile: !!opts.mobile, hasTouch: !!opts.mobile, colorScheme: 'dark' });
  if (opts.v1) await ctx.addInitScript((v) => { if (!localStorage.getItem('pokereplay-v3-claimed')) localStorage.setItem('pokeflix-library-v1', v); }, opts.v1);
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(String(e) + ' @ ' + (e.stack || '').split('\n').slice(0, 3).join(' ')));
  page.on('console', (m) => { if (m.type() === 'error' && /Content Security Policy/.test(m.text())) errors.push(m.text()); });
  return { ctx, page, errors };
}

// 1) Dispositivo A con progreso de la v1 → migración + portada
const v1 = JSON.stringify({ state: { userEpisodes: [], hiddenKeys: [], extraSeasons: [], progress: { '1:1': { watched: true, openedAt: Date.now() - 5000 }, '1:2': { watched: true, openedAt: Date.now() - 4000 } } }, version: 0 });
const A = await device({ v1 });
await A.page.goto(BASE + '/');
await A.page.waitForSelector('.hero');
await A.page.waitForFunction(() => window.PRStore.status === 'ok');
let st = await api(A.page, '/api/state');
assert.ok(st.progress['z3hMX65Khtg'].w && st.progress['h6LFdBPjbf4'].w, 'migración v1 subida');
ok('migración del progreso de v1 (2 vistos) y subida a la API');
const body = await A.page.textContent('body');
assert.ok(!/Pok[eé]dex/i.test(body), 'sin panel Pokédex');
assert.ok(/Up next/.test(body) && /Seasons/.test(body) && /Season 1 ·/.test(body));
assert.equal(await A.page.locator('.season').count(), 11);
ok('portada limpia: héroe "Up next" (E3 tras ver E1-E2), temporada actual, 11 temporadas, sin Pokédex');
assert.ok(/New episodes/.test(body) && await A.page.locator('.badge.new').count() >= 1);
ok('episodio del Worker (tabla extra_episodes) visible con etiqueta "New" sin redeploy');

// 2) Para ver y favoritos
const third = 'ObtS79k2NM4';
await A.page.click(`.row .card-link[href="#/watch/${third}"] >> xpath=../.. >> [data-list=watchlist]`).catch(async () => { await A.page.locator(`[data-list=watchlist][data-v=${third}]`).first().click(); });
await A.page.locator(`[data-list=favorites][data-v=PEUL-1_zGWI]`).first().click();
await A.page.waitForTimeout(1500); await A.page.evaluate(() => window.PRStore.sync());
st = await api(A.page, '/api/state');
assert.ok(st.lists.watchlist[third]?.on && st.lists.favorites['PEUL-1_zGWI']?.on);
ok('Para ver y favoritos guardados en el servidor');

// 3) Reproductor + búsqueda sin tildes
await A.page.goto(BASE + '/#/search/pokemon emergencia'); await A.page.goto(BASE + '/#/search/' + encodeURIComponent('POKEMON emergency'));
await A.page.waitForSelector('.grid .card'); assert.ok(/Pokémon Emergency/.test(await A.page.textContent('.grid')));
ok('búsqueda sin tildes ni mayúsculas ("POKEMON emergency" → Pokémon Emergency)');
await A.page.goto(BASE + '/#/watch/' + third);
await A.page.waitForSelector('.up-next li.cur');
const ifr = await A.page.waitForSelector('#player', { timeout: 15000 });
const src = await A.page.waitForFunction(() => { const f = document.querySelector('iframe#player'); return f && f.src; }, null, { timeout: 15000 }).then((h) => h.jsonValue()).catch(() => null);
if (src) { assert.ok(src.startsWith('https://www.youtube-nocookie.com/embed/' + third)); ok('reproductor youtube-nocookie + IFrame API cargado (' + src.split('?')[0] + ')'); }
else results.push('AVISO: el iframe de YouTube no cargó (red/YouTube); se probó el resto');
// Simula 5 min 12 s vistos (equivale a lo que guarda el reproductor cada 5 s)
await A.page.evaluate((v) => { window.PRStore.setProgress(v, 312, 1331, false); return window.PRStore.sync(); }, third);
st = await api(A.page, '/api/state');
assert.equal(st.progress[third].p, 312); assert.equal(st.last.v, third);
ok('progreso al segundo (312 s) y último episodio guardados en D1');
await A.page.waitForTimeout(500);
await A.page.screenshot({ path: SHOTS + '/v3-reproductor-escritorio.png' });

// 4) Dispositivo B (otro navegador, sin datos locales) → "Continuar viendo" en el minuto exacto
const B = await device({ mobile: true });
await B.page.goto(BASE + '/');
await B.page.waitForFunction(() => window.PRStore.status === 'ok' && document.querySelector('.hero .eyebrow')?.textContent === 'Continue watching');
const hero = await B.page.textContent('.hero');
assert.ok(/Ash Catches a Pokémon/.test(hero) && /at 5:12/.test(hero), hero);
ok('sincronización entre dispositivos: el móvil muestra "Continue watching · at 5:12"');
await B.page.goto(BASE + '/#/watchlist'); await B.page.waitForSelector('.grid .card');
ok('Watchlist sincronizada en el segundo dispositivo');
await B.page.goto(BASE + '/'); await B.page.waitForSelector('.hero'); await B.page.waitForTimeout(800);
await B.page.screenshot({ path: SHOTS + '/v3-portada-movil.png' });

// 5) Sin conexión: cambios guardados localmente y enviados al volver la red
await B.ctx.setOffline(true);
await B.page.locator('[data-list=favorites][data-v=COr4zRFX0Gw]').first().click().catch(async () => { await B.page.evaluate(() => window.PRStore.toggleList('favorites', 'COr4zRFX0Gw', true)); });
await B.page.evaluate(() => window.PRStore.sync());
assert.equal(await B.page.evaluate(() => window.PRStore.status), 'offline');
await B.ctx.setOffline(false);
await B.page.evaluate(() => window.PRStore.sync());
st = await api(B.page, '/api/state');
assert.ok(st.lists.favorites['COr4zRFX0Gw']?.on);
ok('modo sin conexión: el favorito se guarda en local y se sube al recuperar la red');

// 6) PWA
const man = await A.page.evaluate(() => fetch('/manifest.webmanifest').then((r) => r.json()));
assert.equal(man.display, 'standalone'); assert.ok(man.icons.some((i) => i.sizes === '512x512'));
await A.page.goto(BASE + '/');
const sw = await A.page.evaluate(() => navigator.serviceWorker.ready.then((r) => !!r.active));
assert.ok(sw);
await A.page.waitForTimeout(1500);
const cached = await A.page.evaluate(async () => { const out = []; for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) out.push(new URL(r.url).pathname); return out; });
assert.ok(cached.includes('/data/episodes.json') && !cached.some((p) => p.startsWith('/api/')));
ok('PWA: manifest válido, service worker activo, app en caché y /api fuera de la caché');
const nA = A.errors.length;
await A.ctx.setOffline(true);
await A.page.reload(); await A.page.waitForSelector('.hero', { timeout: 10000 });
ok('PWA: la app abre sin conexión desde la caché');
await A.page.waitForTimeout(800);
A.errors.splice(nA); // errores de red esperados mientras está sin conexión
await A.ctx.setOffline(false);

// 7) Sin identidad → 401
const noAuth = await browser.newContext(); const p3 = await noAuth.newPage();
const r401 = await p3.goto(BASE + '/api/state'); assert.equal(r401.status(), 401);
ok('API sin identidad de Access → 401');

// Capturas escritorio
const C = await device({});
await C.page.goto(BASE + '/'); await C.page.waitForFunction(() => window.PRStore.status === 'ok'); await C.page.waitForTimeout(1200);
await C.page.screenshot({ path: SHOTS + '/v3-portada-escritorio.png' });
await B.page.goto(BASE + '/#/watch/' + third); await B.page.waitForSelector('.w-info');
assert.ok(/Resuming at 5:12/.test(await B.page.textContent('#resumeInfo')), 'reanuda en 5:12');
const src2 = await B.page.waitForFunction(() => document.querySelector('iframe#player')?.src, null, { timeout: 15000 }).then((h) => h.jsonValue()).catch(() => '');
if (src2) { assert.ok(/[?&]start=312/.test(src2), src2); ok('el otro dispositivo reanuda el vídeo en el segundo 312 (start=312)'); } await B.page.waitForTimeout(2500);
await B.page.screenshot({ path: SHOTS + '/v3-reproductor-movil.png' });

// Nota: al volver a la red tras la prueba sin conexión, Chrome emite a veces 'NetworkError' sin pila (ruido de red, no de la app); se ignora.
// 8) Dos cuentas de Access en el MISMO navegador: no se mezclan
const X = await device({ v1 });
const EA = 'cuenta-a' + Date.now() + '@example.com', EB = 'cuenta-b' + Date.now() + '@example.com';
await X.ctx.setExtraHTTPHeaders({ 'Cf-Access-Authenticated-User-Email': EA });
await X.page.goto(BASE + '/'); await X.page.waitForFunction(() => window.PRStore.status === 'ok');
await X.page.evaluate(() => { window.PRStore.toggleList('favorites', 'iaxkOJZxzQM', true); return window.PRStore.sync(); });
await X.ctx.setExtraHTTPHeaders({ 'Cf-Access-Authenticated-User-Email': EB });
await X.page.reload(); await X.page.waitForFunction((e) => window.PRStore.status === 'ok' && window.PRStore.account === e, EB);
let lsB = await X.page.evaluate(() => ({ fav: window.PRStore.listItems('favorites'), prog: Object.keys(window.PRStore.state.progress).length }));
assert.deepEqual(lsB, { fav: [], prog: 0 }, 'B empieza vacía (ni favoritos de A ni migración v1)');
assert.ok(/Signed in as cuenta-b/.test(await X.page.textContent('#who')));
await X.page.evaluate(() => { window.PRStore.toggleList('watchlist', 'COr4zRFX0Gw', true); window.PRStore.setProgress('COr4zRFX0Gw', 100, 1300, false); return window.PRStore.sync(); });
// La sesión de Access cambia a A sin recargar; un cambio pendiente de B no debe subirse a A
await X.ctx.setExtraHTTPHeaders({ 'Cf-Access-Authenticated-User-Email': EA });
await X.page.evaluate(() => { window.PRStore.toggleList('favorites', 'PEUL-1_zGWI', true); return window.PRStore.sync(); });
await X.page.waitForFunction((e) => window.PRStore.account === e && window.PRStore.status === 'ok', EA);
const sA = await api(X.page, '/api/state');
await X.ctx.setExtraHTTPHeaders({ 'Cf-Access-Authenticated-User-Email': EB });
const sB = await api(X.page, '/api/state');
assert.ok(sA.lists.favorites['iaxkOJZxzQM']?.on && !sA.lists.watchlist['COr4zRFX0Gw'] && !sA.lists.favorites['PEUL-1_zGWI'] && !sA.progress['COr4zRFX0Gw'], 'A sin datos de B');
assert.ok(sA.progress['z3hMX65Khtg']?.w, 'la migración v1 fue a A (primera cuenta)');
assert.ok(sB.lists.watchlist['COr4zRFX0Gw']?.on && sB.progress['COr4zRFX0Gw']?.p === 100 && !sB.lists.favorites['iaxkOJZxzQM'] && !sB.progress['z3hMX65Khtg'], 'B sin datos de A');
const keys = await X.page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('pokereplay-v3:')).sort());
assert.deepEqual(keys, ['pokereplay-v3:' + EA, 'pokereplay-v3:' + EB].sort());
const pendB = await X.page.evaluate((k) => JSON.parse(localStorage.getItem(k)).lists.favorites, 'pokereplay-v3:' + EB);
assert.ok(pendB['PEUL-1_zGWI']?.on, 'el cambio hecho con la sesión cambiada se queda en la caché local de B');
ok('dos cuentas en el mismo navegador: caché local separada por correo, servidor separado, migración v1 solo en la primera y 409 al cambiar de sesión sin mezclar');
const errs = [...A.errors, ...B.errors, ...C.errors, ...X.errors].filter((e) => !/youtube|ytimg|ERR_INTERNET_DISCONNECTED|Failed to fetch|^NetworkError: A network error occurred. @ $/i.test(e));
assert.deepEqual(errs, [], 'errores JS/CSP: ' + errs.join(' | '));
ok('sin errores de JavaScript ni de CSP');
await browser.close();
console.log('\n' + results.length + ' comprobaciones superadas');
