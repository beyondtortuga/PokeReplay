// Reproduce y comprueba la actualización desde la PWA/SW de la v3.4 a la v3.5.1.
// 1) Con un SW v3.4 ya cacheado, el HTML nuevo (botón EN/ES) no se queda con el app.js viejo:
//    el clic debe funcionar en la PRIMERA visita tras el "despliegue", sin recargar.
// 2) Si /data/episodes.es.json responde 302 (como Access sin cookie), la interfaz sí cambia a ES
//    (los títulos de episodio se quedan en inglés).
// Uso: node tests/sw-upgrade.mjs
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PW || '/home/box/ittai/pokemon-tv/.tools/node_modules/playwright-core');

const V34 = '/home/box/ittai/pokemon-tv/web-v3/public';
const V351 = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../public');
const ROOT = '/tmp/pr-sw-upgrade/live';
const PORT = process.env.PORT ? +process.env.PORT : 18792;
const BASE = 'http://127.0.0.1:' + PORT;
const mime = { '.html':'text/html; charset=utf-8', '.js':'application/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.json':'application/json', '.webmanifest':'application/manifest+json', '.svg':'image/svg+xml', '.png':'image/png', '.txt':'text/plain' };

fs.mkdirSync(ROOT, { recursive: true });
function deploy(src) { fs.cpSync(src, ROOT, { recursive: true, force: true }); }
let redirectEsJson = false;

const server = http.createServer((req, res) => {
  const u = new URL(req.url, BASE);
  let p = decodeURIComponent(u.pathname);
  if (p === '/') p = '/index.html';
  if (redirectEsJson && p === '/data/episodes.es.json') {
    res.writeHead(302, { Location: 'https://bitcld.cloudflareaccess.com/cdn-cgi/access/login/example?redirect_url=%2Fdata%2Fepisodes.es.json' });
    return res.end();
  }
  const file = path.join(ROOT, p);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404); return res.end('not found');
  }
  const headers = { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' };
  if (p === '/sw.js' || p === '/index.html' || p.startsWith('/data/') || p.startsWith('/js/') || p.startsWith('/css/')) headers['Cache-Control'] = 'no-cache';
  res.writeHead(200, headers);
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));

const browser = await chromium.launch({ executablePath: process.env.CHROME || '/opt/ungoogled-chromium/chrome', args: ['--no-sandbox'] });
const results = [];
const ok = (m) => { results.push(m); console.log('OK', m); };

async function withV34(page) {
  deploy(V34);
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.querySelector('.hero, main') && window.PRStore);
  await page.evaluate(() => navigator.serviceWorker.register('/sw.js'));
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  const caches = await page.evaluate(async () => (await caches.keys()).sort());
  assert.deepEqual(caches, ['pr-v3.4-2026-11-22']);
  assert.equal(await page.locator('[data-lang]').count(), 0);
}

// --- 1) v3.4 → v3.5.1, navegador en-US: el clic funciona en la primera visita ---
{
  const ctx = await browser.newContext({ locale: 'en-US', viewport: { width: 1280, height: 800 }, colorScheme: 'dark' });
  const page = await ctx.newPage();
  await withV34(page);
  deploy(V351);
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-lang=es]');
  await page.waitForSelector('.hero, .row, main h2');
  const before = await page.evaluate(() => ({
    lang: document.documentElement.lang,
    nav: document.querySelector('.nav').innerText,
    seasons: /Seasons/.test(document.body.innerText),
    scripts: [...document.scripts].map((s) => s.src.replace(location.origin, '')),
  }));
  assert.equal(before.lang, 'en');
  assert.ok(/Home/.test(before.nav));
  assert.ok(before.scripts.includes('/js/app.v351.js') && before.scripts.includes('/js/i18n.v351.js'));
  await page.click('[data-lang=es]');
  await page.waitForFunction(() => document.documentElement.lang === 'es' && /Temporadas/.test(document.body.innerText));
  const after = await page.evaluate(() => ({
    lang: document.documentElement.lang,
    stored: localStorage.getItem('pokereplay-lang'),
    nav: document.querySelector('.nav').innerText,
    temporadas: /Temporadas/.test(document.body.innerText),
    pressed: [...document.querySelectorAll('[data-lang]')].filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.dataset.lang),
  }));
  assert.equal(after.lang, 'es');
  assert.equal(after.stored, 'es');
  assert.ok(/Inicio/.test(after.nav) && /Para ver/.test(after.nav));
  assert.ok(after.temporadas);
  assert.deepEqual(after.pressed, ['es']);
  ok('v3.4 → v3.5.1 (en-US): en la primera visita tras el despliegue, pulsar ES cambia nav, portada, lang y localStorage (sin recargar)');
  await ctx.close();
}

// --- 2) v3.4 → v3.5.1, navegador es-ES: la portada ya sale en español en la primera visita ---
{
  const ctx = await browser.newContext({ locale: 'es-ES', viewport: { width: 1280, height: 800 }, colorScheme: 'dark' });
  const page = await ctx.newPage();
  await withV34(page);
  deploy(V351);
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-lang=es]');
  await page.waitForFunction(() => /Temporadas/.test(document.body.innerText) && /Inicio/.test(document.querySelector('.nav').innerText));
  ok('v3.4 → v3.5.1 (es-ES): en la primera visita, nav y portada salen en español (no se queda «Seasons» del app.js viejo)');
  await page.click('[data-lang=en]');
  await page.waitForFunction(() => document.documentElement.lang === 'en' && /Seasons/.test(document.body.innerText));
  ok('v3.4 → v3.5.1 (es-ES): pulsar EN en esa misma visita vuelve a inglés');
  await ctx.close();
}

// --- 3) episodes.es.json → 302 (Access sin sesión): la interfaz sí cambia; los títulos se quedan en inglés ---
{
  const ctx = await browser.newContext({ locale: 'en-US', viewport: { width: 1280, height: 800 }, colorScheme: 'dark' });
  const page = await ctx.newPage();
  deploy(V351);
  redirectEsJson = true;
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-lang=es]');
  await page.waitForSelector('.card, .season, .hero');
  await page.click('[data-lang=es]');
  await page.waitForFunction(() => document.documentElement.lang === 'es' && /Temporadas/.test(document.body.innerText));
  const body = await page.textContent('body');
  assert.ok(/Inicio/.test(body) && /Temporadas/.test(body));
  // sin el JSON en ES no puede haber títulos oficiales; la interfaz sí está en ES
  const hasEsTitle = /Ash atrapa un Pokémon|Emergencia Pokémon|¡Pokémon, te elijo a ti!/.test(body);
  const hasEnSeason = /Indigo League|The Johto Journeys|Diamond and Pearl|Battle Frontier/.test(body);
  if (hasEsTitle) {
    console.log('WARN: apareció un título en ES pese al 302; body sample:', body.slice(0, 1500));
  }
  assert.equal(hasEsTitle, false, 'no debe mostrar títulos oficiales en ES si episodes.es.json falló');
  assert.ok(hasEnSeason || /Season 1|Pokémon/.test(body), 'la lista sigue con los nombres en inglés');
  ok('si episodes.es.json responde 302 (Access), el selector igual pasa la interfaz a ES y los títulos se quedan en inglés');
  redirectEsJson = false;
  await ctx.close();
}

await browser.close();
server.close();
console.log('\n' + results.length + ' comprobaciones superadas');
