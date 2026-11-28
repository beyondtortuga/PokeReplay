/* PokéReplay v3.5 · i18n en el cliente (EN / ES), sin servicios ni build.
   - Idioma: el guardado en localStorage["pokereplay-lang"]; si no hay, el del navegador (es* → ES, el resto → EN).
   - Los textos fijos de index.html llevan data-i18n / data-i18n-html / data-i18n-attr; los de app.js usan PRI18n.t(clave, {vars}).
   - Valores {one, other} = plural según {n}. Los nombres de temporadas/regiones y los títulos de episodio en español
     están en /data/episodes.es.json (los carga app.js solo cuando hace falta). */
(function () {
  'use strict';
  var KEY = 'pokereplay-lang', LANGS = ['en', 'es'];
  var S = {
    en: {
      skip: 'Skip to content', brandAria: 'PokéReplay, home', searchLabel: 'Search episodes', searchPh: 'Search by title, number or season…',
      navAria: 'Main', navHome: 'Home', navWatchlist: 'Watchlist', navFavorites: 'Favorites', syncTitle: 'Sync status', status: 'Status',
      themeAria: 'Toggle light/dark theme', langAria: 'Language',
      footer: 'Private site. Episodes play from the official YouTube channel <a href="https://www.youtube.com/@pokemontv" rel="noopener" target="_blank">Pokémon TV</a>. Pokémon © Nintendo, Creatures, GAME FREAK, TPC.',
      sAbbr: 'S', badgeNew: 'New', badgeSeen: 'Watched', left: '{t} left',
      listWatchlist: 'Watchlist', listWatchlistOn: 'In Watchlist', listFavorite: 'Favorite',
      addWatchlist: 'Add to Watchlist', removeWatchlist: 'Remove from Watchlist', addFavorite: 'Add to Favorites', removeFavorite: 'Remove from Favorites',
      seeAll: 'See all', continueWatching: 'Continue watching', upNext: 'Up next', atTime: ' · at {t}', resume: 'Resume', playNow: 'Play now',
      welcome: 'Welcome', welcomeH: 'Every Pokémon episode, from the very first one',
      welcomeSub: '{n} episodes across {m} seasons. Your progress is saved to the second and synced across your devices.', startEp1: 'Start with episode 1',
      keepWatching: 'Keep watching', newEpisodes: 'New episodes', seasonRow: 'Season {n} · {name}', seasons: 'Seasons', otherRegion: 'Other',
      episodes: { one: '{n} episode', other: '{n} episodes' }, watchedN: '{n} watched', season: 'Season', seasonH: 'Season {n}: {name}',
      search: 'Search', results: { one: '{n} result', other: '{n} results' }, noResults: 'No matching episodes. Try another word, “s3” or “3x12”.',
      library: 'Your library', favorites: 'Favorites', synced: 'synced across all your devices',
      emptyWatchlist: 'Nothing saved yet. Tap “+” on any episode to add it.', emptyFavorites: 'No favorites yet. Tap the heart on any episode.',
      notFound: 'Not found', backHome: 'Back to home',
      resuming: 'Resuming at {t}', watchedThis: 'You have watched this one', duration: 'Duration {d}',
      prev: 'Previous', prevAria: 'Previous episode', next: 'Next', nextAria: 'Next episode', watched: 'Watched', markWatched: 'Mark as watched', autoNext: 'Autoplay next',
      shortcuts: 'Shortcuts: <kbd>K</kbd> pause · <kbd>J</kbd>/<kbd>L</kbd> ±10 s · <kbd>N</kbd>/<kbd>P</kbd> next/previous · <kbd>/</kbd> search',
      seasonEpisodes: 'Episodes in this season',
      toastAddWatchlist: 'Added to Watchlist', toastRemoveWatchlist: 'Removed from Watchlist', toastAddFavorite: 'Added to Favorites', toastRemoveFavorite: 'Removed from Favorites',
      toastUpNext: 'Up next: {t}', toastImported: 'Imported your previous progress ({n} episodes)',
      videoUnavailable: 'This video is not available right now. <a href="https://www.youtube.com/watch?v={v}" target="_blank" rel="noopener">Open on YouTube</a>',
      playerFail: 'Could not load the player (are you offline?).', loadFail: 'Could not load the episodes. Check your connection and reload.',
      sync_idle: 'Not synced yet', sync_syncing: 'Syncing…', sync_ok: 'Synced', sync_offline: 'Offline · saved on this device',
      sync_error: 'Server unavailable · saved on this device', sync_auth: 'Session expired · reload to sign in', signedIn: 'Signed in as {e}'
    },
    es: {
      skip: 'Saltar al contenido', brandAria: 'PokéReplay, inicio', searchLabel: 'Buscar episodios', searchPh: 'Buscar por título, número o temporada…',
      navAria: 'Principal', navHome: 'Inicio', navWatchlist: 'Para ver', navFavorites: 'Favoritos', syncTitle: 'Estado de la sincronización', status: 'Estado',
      themeAria: 'Cambiar entre tema claro y oscuro', langAria: 'Idioma',
      footer: 'Sitio privado. Los episodios se reproducen desde el canal oficial de YouTube <a href="https://www.youtube.com/@pokemontv" rel="noopener" target="_blank">Pokémon TV</a>. Pokémon © Nintendo, Creatures, GAME FREAK, TPC.',
      sAbbr: 'T', badgeNew: 'Nuevo', badgeSeen: 'Visto', left: 'faltan {t}',
      listWatchlist: 'Para ver', listWatchlistOn: 'En Para ver', listFavorite: 'Favorito',
      addWatchlist: 'Añadir a Para ver', removeWatchlist: 'Quitar de Para ver', addFavorite: 'Añadir a Favoritos', removeFavorite: 'Quitar de Favoritos',
      seeAll: 'Ver todo', continueWatching: 'Continuar viendo', upNext: 'Siguiente episodio', atTime: ' · en {t}', resume: 'Reanudar', playNow: 'Ver ahora',
      welcome: 'Bienvenido', welcomeH: 'Todos los episodios de Pokémon, desde el primero',
      welcomeSub: '{n} episodios en {m} temporadas. Tu progreso se guarda al segundo y se sincroniza entre tus dispositivos.', startEp1: 'Empezar por el episodio 1',
      keepWatching: 'Seguir viendo', newEpisodes: 'Nuevos episodios', seasonRow: 'Temporada {n} · {name}', seasons: 'Temporadas', otherRegion: 'Otras',
      episodes: { one: '{n} episodio', other: '{n} episodios' }, watchedN: { one: '{n} visto', other: '{n} vistos' }, season: 'Temporada', seasonH: 'Temporada {n}: {name}',
      search: 'Búsqueda', results: { one: '{n} resultado', other: '{n} resultados' }, noResults: 'No hay episodios que coincidan. Prueba con otra palabra, «t3» o «3x12».',
      library: 'Tu biblioteca', favorites: 'Favoritos', synced: 'sincronizado en todos tus dispositivos',
      emptyWatchlist: 'Aún no has guardado nada. Toca «+» en cualquier episodio para añadirlo.', emptyFavorites: 'Aún no tienes favoritos. Toca el corazón en cualquier episodio.',
      notFound: 'No encontrado', backHome: 'Volver al inicio',
      resuming: 'Se reanuda en {t}', watchedThis: 'Ya has visto este episodio', duration: 'Duración {d}',
      prev: 'Anterior', prevAria: 'Episodio anterior', next: 'Siguiente', nextAria: 'Episodio siguiente', watched: 'Visto', markWatched: 'Marcar como visto', autoNext: 'Reproducir el siguiente automáticamente',
      shortcuts: 'Atajos: <kbd>K</kbd> pausa · <kbd>J</kbd>/<kbd>L</kbd> ±10 s · <kbd>N</kbd>/<kbd>P</kbd> siguiente/anterior · <kbd>/</kbd> buscar',
      seasonEpisodes: 'Episodios de esta temporada',
      toastAddWatchlist: 'Añadido a Para ver', toastRemoveWatchlist: 'Quitado de Para ver', toastAddFavorite: 'Añadido a Favoritos', toastRemoveFavorite: 'Quitado de Favoritos',
      toastUpNext: 'A continuación: {t}', toastImported: 'Se importó tu progreso anterior ({n} episodios)',
      videoUnavailable: 'Este vídeo no está disponible ahora mismo. <a href="https://www.youtube.com/watch?v={v}" target="_blank" rel="noopener">Abrir en YouTube</a>',
      playerFail: 'No se pudo cargar el reproductor (¿estás sin conexión?).', loadFail: 'No se pudieron cargar los episodios. Comprueba tu conexión y recarga la página.',
      sync_idle: 'Aún sin sincronizar', sync_syncing: 'Sincronizando…', sync_ok: 'Sincronizado', sync_offline: 'Sin conexión · guardado en este dispositivo',
      sync_error: 'Servidor no disponible · guardado en este dispositivo', sync_auth: 'Sesión caducada · recarga para iniciar sesión', signedIn: 'Sesión iniciada como {e}'
    }
  };
  var lang = 'en', listeners = [];
  function detect() {
    try { var s = localStorage.getItem(KEY); if (LANGS.indexOf(s) >= 0) return s; } catch (e) {}
    var nav = (navigator.languages && navigator.languages[0]) || navigator.language || '';
    return /^es(\b|-|_)/i.test(nav) ? 'es' : 'en';
  }
  function t(key, vars) {
    var v = S[lang][key]; if (v === undefined) v = S.en[key]; if (v === undefined) return key;
    if (v && typeof v === 'object') v = (vars && vars.n === 1) ? v.one : v.other;
    return v.replace(/\{(\w+)\}/g, function (m, k) { return vars && vars[k] !== undefined ? vars[k] : m; });
  }
  function applyStatic() {
    var d = document;
    d.querySelectorAll('[data-i18n]').forEach(function (el) { el.textContent = t(el.getAttribute('data-i18n')); });
    d.querySelectorAll('[data-i18n-html]').forEach(function (el) { el.innerHTML = t(el.getAttribute('data-i18n-html')); });
    d.querySelectorAll('[data-i18n-attr]').forEach(function (el) {
      el.getAttribute('data-i18n-attr').split(';').forEach(function (p) { var kv = p.split(':'); if (kv[1]) el.setAttribute(kv[0], t(kv[1])); });
    });
    d.querySelectorAll('[data-lang]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-lang') === lang)); });
  }
  function setLang(l, silent) {
    if (LANGS.indexOf(l) < 0) return;
    lang = l; document.documentElement.lang = l;
    if (!silent) try { localStorage.setItem(KEY, l); } catch (e) {}
    applyStatic();
    if (!silent) listeners.forEach(function (f) { try { f(l); } catch (e) {} });
  }
  lang = detect(); document.documentElement.lang = lang;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', applyStatic); else applyStatic();
  window.PRI18n = { t: t, setLang: setLang, apply: applyStatic, on: function (f) { listeners.push(f); }, get lang() { return lang; } };
  // El clic vive aquí (no en app.js) para que el selector funcione aunque un SW antiguo siga sirviendo el app.js viejo.
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-lang]');
    if (b && b.getAttribute('data-lang') !== lang) setLang(b.getAttribute('data-lang'));
  });
})();
