# PokéReplay v3

Web privada para ver los episodios completos del canal oficial de YouTube **Pokémon TV**, con el progreso sincronizado entre dispositivos.

- **Frontend**: HTML/CSS/JS sin compilación (`public/`), reproductor `youtube-nocookie` + IFrame API, PWA instalable.
- **Backend**: Cloudflare Pages Functions (`functions/`) + base de datos **D1** (`schema.sql`).
- **Episodios nuevos**: Worker programado aparte (`workers/episodios-nuevos/`), una vez al mes.
- **Acceso**: Cloudflare Access protege todo el dominio (web y `/api`). La API identifica al usuario validando el JWT de Access.
- Todo cabe en el plan gratuito de Cloudflare.

## Estructura

```
public/                 web estática (lo que publica Cloudflare Pages)
  index.html, css/, js/, icons/, sw.js, manifest.webmanifest, _headers, robots.txt
  data/episodes.json    542 episodios (T1–T11) — s, e, t (título), v (id YouTube), d (duración)
functions/              Pages Functions (API)
  api/_middleware.js    identidad de Access (401 si no hay)
  api/me.js             GET  /api/me
  api/state.js          GET  /api/state      → progreso, Para ver, favoritos, último episodio
  api/sync.js           POST /api/sync       → envía cambios; gana el más reciente por episodio
  api/episodes.js       GET  /api/episodes   → episodios nuevos que guarda el Worker
  _lib/auth.js          validación del JWT de Cloudflare Access
schema.sql              tablas de D1
wrangler.toml           configuración de Pages (salida public/, binding DB, variables de Access)
workers/episodios-nuevos/  Worker con cron mensual (su propio wrangler.toml)
work/actualizar-episodios.py  alternativa local con yt-dlp
tests/                  pruebas (e2e en Chrome headless y Worker)
```

## Por qué D1 y no KV

El progreso se guarda cada pocos segundos mientras ves un episodio. KV gratis solo admite **1.000 escrituras al día** y es de consistencia eventual (otro dispositivo puede tardar hasta ~60 s en ver el cambio). D1 gratis permite **100.000 escrituras al día**, es consistente y deja hacer la fusión "gana el más reciente" en una sola consulta SQL. Además, la misma base la comparte el Worker de episodios nuevos.

## Cómo funciona la sincronización

- Todo se guarda primero en el navegador, **separado por cuenta**: `localStorage["pokereplay-v3:<correo de Access>"]` (el correo sale de `GET /api/me`). Así la web funciona sin conexión o si la API falla.
- **Varias cuentas**: cada correo de Access tiene su propio progreso, Watchlist y favoritos, en local y en D1. Cada envío lleva la cabecera `X-PR-Account`; si la sesión de Access ya es de otra cuenta, la API responde **409**, la web cambia a la caché de la otra cuenta y no sube nada de una a otra.
- Los cambios pendientes se envían a `POST /api/sync` (cada ~15 s viendo un episodio, al pausar, al cambiar de pestaña con `sendBeacon` y al recuperar la conexión). Cada registro lleva su marca de tiempo y en el servidor gana el más reciente.
- El punto verde de la barra superior indica el estado: verde = sincronizado; amarillo = sincronizando; rojo = sin conexión, servidor caído o sesión de Access caducada (en ese caso, recarga).
- **Migración**: si el navegador tiene el progreso de la v1 (clave `pokeflix-library-v1`), se importa una sola vez y solo en la **primera cuenta** que entra (marca `pokereplay-v3-claimed`).
- **Idioma (v3.5)**: interfaz **EN / ES** con selector en la barra superior. Se guarda en `localStorage["pokereplay-lang"]`; si no hay nada guardado, manda el idioma del navegador (`es*` → ES, el resto → EN) y se actualiza `<html lang>`. Rutas sin cambios (`#/watch/…`, `#/season/N`, `#/search/…`, `#/watchlist`, `#/favorites`).
  - `public/js/i18n.v351.js`: textos de la interfaz en los dos idiomas (`PRI18n.t(clave, {vars})`; los de `index.html` llevan `data-i18n`, `data-i18n-html` o `data-i18n-attr`). Para añadir un texto: una clave en `en` y otra en `es`.
  - `public/data/episodes.es.json`: nombres de temporadas y regiones/sagas y título oficial de **España** de cada episodio (clave = ID de vídeo de YouTube), generado desde WikiDex con `work/i18n/build-es.py` (`fetch.mjs` descarga las listas con Chrome headless, `parse.py` las convierte a `wikidex_rows.json`). Solo se descarga si el idioma es ES; si falla, se ve el inglés.
  - Los episodios nuevos que añade el Worker (título de YouTube, en inglés) se muestran con su título original también en ES; para traducirlos, añade su ID a `episodes.es.json`.
  - Los vídeos siguen siendo los de YouTube (audio en inglés). El manifest de la PWA no cambia de idioma.
  - **v3.5.1**: los archivos que cambian (`app.v351.js`, `i18n.v351.js`, `app.v351.css`) llevan la versión en el nombre. Así, si queda un service worker antiguo (que sirve JS desde la caché), el HTML nuevo pide una ruta que no está en esa caché y el selector EN/ES funciona en la primera visita, sin recargar.

## Puesta en marcha (una sola vez)

Necesitas Node.js 18+ y una cuenta de Cloudflare (plan gratis). Los comandos se ejecutan dentro de esta carpeta.

### 1. Repositorio en GitHub
```bash
git init && git add . && git commit -m "PokéReplay v3"
# Crea un repositorio PRIVADO vacío en github.com (p. ej. pokereplay) y luego:
git remote add origin git@github.com:TU_USUARIO/pokereplay.git
git branch -M main && git push -u origin main
```

### 2. Base de datos D1
```bash
npx wrangler login
npx wrangler d1 create pokereplay
```
Copia el `database_id` que aparece y pégalo en **`wrangler.toml`** y en **`workers/episodios-nuevos/wrangler.toml`** (los dos usan la misma base). Después crea las tablas:
```bash
npx wrangler d1 execute pokereplay --remote --file=schema.sql
```
Haz commit y push del cambio del `database_id` (no es secreto).

### 3. Cloudflare Pages
1. Panel de Cloudflare → **Workers & Pages → Create → Pages → Connect to Git** → elige el repositorio.
2. *Framework preset*: **None**. *Build command*: vacío. *Build output directory*: **`public`**.
3. Despliega. Como el repositorio tiene `wrangler.toml` con `pages_build_output_dir`, Pages toma de ahí el binding **`DB`** (D1) y las variables. Comprueba en *Settings → Bindings* que aparece `DB → pokereplay`.
4. Cada `git push` a `main` vuelve a publicar la web sola.

### 4. Cloudflare Access (proteger TODO, incluida /api)
1. Panel → **Zero Trust → Access → Applications → Add an application → Self-hosted**.
2. Dominio: `pokereplay.pages.dev` **sin ruta** (así cubre `/` y `/api/*`). Añade otra entrada `*.pokereplay.pages.dev` para proteger también las vistas previas de cada commit. Si usas dominio propio, añádelo también.
3. Política: *Allow* → *Emails* → tu correo (y el de quien quieras). Método de acceso: código de un solo uso por correo (One-time PIN).
4. Copia el **Application Audience (AUD) Tag** de la aplicación y tu **team domain** (Zero Trust → Settings → Custom Pages, p. ej. `tuequipo.cloudflareaccess.com`).
5. Pon ambos en `wrangler.toml`:
   ```toml
   [vars]
   ACCESS_TEAM_DOMAIN = "tuequipo.cloudflareaccess.com"
   ACCESS_AUD = "el-aud-tag"
   ```
   y haz push. Con esto la API comprueba la firma del JWT (`Cf-Access-Jwt-Assertion` o cookie `CF_Authorization`), el AUD, el emisor y la caducidad; si falta o no es válido, responde **401**. **No** definas `ALLOW_INSECURE_DEV` en producción: sin las dos variables de Access la API rechaza todo.

### 5. Worker mensual de episodios nuevos
Las Pages Functions no admiten tareas programadas (cron), por eso va en un Worker aparte que escribe en la misma D1:
```bash
cd workers/episodios-nuevos
# 1) Edita wrangler.toml: database_id y PLAYLISTS con las listas del canal → temporada, p. ej.
#    PLAYLISTS = '{"PLxxxxxxxx": 11, "PLyyyyyyyy": 12}'
# 2) (Recomendado) clave de YouTube Data API v3 como secreto (Google Cloud → APIs → YouTube Data API v3 → Credenciales):
npx wrangler secret put YT_API_KEY
# 3) Publicar
npx wrangler deploy
```
- Se ejecuta el **día 1 de cada mes a las 06:00 UTC** (`crons` en su `wrangler.toml`). No tiene URL pública.
- Con `YT_API_KEY` recorre la lista completa, ignora vídeos privados y trae la duración. Sin clave usa el feed RSS de la lista (solo los 15 vídeos más recientes, sin duración).
- Guarda los episodios que no estén en `episodes.json` en la tabla `extra_episodes`. La web los lee de `/api/episodes` y los muestra con la etiqueta **New** durante 30 días, sin volver a desplegar.
- Para probarlo sin esperar al día 1: panel → Worker → *Settings → Triggers → Cron* → probar, o en local `npx wrangler dev --test-scheduled` y abrir `http://localhost:8787/__scheduled`.
- Mira los registros en el panel del Worker (*Logs*): escribe `Episodios nuevos guardados: N`.

**Alternativa local (sin Worker)**: `work/actualizar-episodios.py` usa yt-dlp para añadir los episodios a `public/data/episodes.json`; luego haces commit y push (instrucciones dentro del script).

### 6. Instalar en el móvil (PWA)
Abre la web en Chrome (Android) → menú ⋮ → **Instalar aplicación** / **Añadir a pantalla de inicio**. En iPhone: Safari → Compartir → **Añadir a pantalla de inicio**. La primera vez pedirá el código de Access; después se abre como una app. El service worker guarda la web para abrirla sin conexión, pero nunca guarda `/api` ni las páginas de inicio de sesión de Access.

## Desarrollo y pruebas en local
```bash
npm i -D wrangler playwright-core            # o usa los de ../.tools
cp .dev.vars.example .dev.vars                 # ALLOW_INSECURE_DEV=1 SOLO en local
npx wrangler d1 execute pokereplay --local --file=schema.sql
npx wrangler pages dev --port 8788
# La API pide la cabecera de Access; simúlala:
curl -H "Cf-Access-Authenticated-User-Email: yo@example.com" http://127.0.0.1:8788/api/state
# Pruebas en Chrome headless (con pages dev arrancado):
CHROME=/ruta/a/chrome node tests/e2e.mjs
SHOTS=../capturas CHROME=/ruta/a/chrome node tests/i18n.mjs   # selector EN/ES (v3.5); en local pon ACCESS_TEAM_DOMAIN= y ACCESS_AUD= vacíos en .dev.vars
```

## Atajos de teclado
`/` buscar · `K` o espacio pausa · `J`/`L` −10 s/+10 s · `N`/`P` siguiente/anterior episodio.

## Seguridad
- `_headers`: CSP estricta (solo YouTube para el reproductor y miniaturas), `X-Frame-Options: DENY`, HSTS, `noindex` (también `robots.txt` y `<meta name="robots">`).
- Los datos de cada usuario se separan por el correo que da Access.
- No hay contraseñas propias: el inicio de sesión lo hace Cloudflare Access.
