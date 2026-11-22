// PokéReplay v3 · Worker mensual: busca episodios nuevos en las listas de Pokémon TV y los guarda en D1.
// La web los lee en /api/episodes y los muestra con la etiqueta «Nuevo» sin volver a desplegar.
import base from '../../../public/data/episodes.json';

const KNOWN = new Set(base.episodes.map((e) => e.v));

function isoToClock(iso) {
  const m = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(iso || '');
  if (!m) return '';
  const h = +(m[1] || 0), mi = +(m[2] || 0), s = +(m[3] || 0);
  const mm = h ? String(mi).padStart(2, '0') : String(mi);
  return (h ? h + ':' : '') + mm + ':' + String(s).padStart(2, '0');
}

async function fromApi(playlistId, key) {
  const items = [];
  let page = '';
  do {
    const u = `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet,contentDetails,status&maxResults=50&playlistId=${playlistId}&key=${key}${page ? '&pageToken=' + page : ''}`;
    const r = await fetch(u);
    if (!r.ok) throw new Error('YouTube API ' + r.status);
    const j = await r.json();
    for (const it of j.items || []) {
      if (it.status && it.status.privacyStatus !== 'public') continue; // p. ej. los 4 privados de T11
      items.push({ v: it.contentDetails.videoId, title: it.snippet.title, pos: it.snippet.position, pub: it.contentDetails.videoPublishedAt || it.snippet.publishedAt });
    }
    page = j.nextPageToken || '';
  } while (page);
  // Duraciones
  for (let i = 0; i < items.length; i += 50) {
    const ids = items.slice(i, i + 50).map((x) => x.v).filter((v) => !KNOWN.has(v));
    if (!ids.length) continue;
    const r = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=contentDetails&id=${ids.join(',')}&key=${key}`);
    if (!r.ok) continue;
    const j = await r.json();
    for (const v of j.items || []) { const it = items.find((x) => x.v === v.id); if (it) it.d = isoToClock(v.contentDetails.duration); }
  }
  return items;
}

async function fromRss(playlistId) {
  const r = await fetch(`https://www.youtube.com/feeds/videos.xml?playlist_id=${playlistId}`);
  if (!r.ok) throw new Error('RSS ' + r.status);
  const xml = await r.text();
  const out = [];
  for (const m of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const e = m[1];
    const v = (/<yt:videoId>([^<]+)<\/yt:videoId>/.exec(e) || [])[1];
    const t = (/<title>([^<]*)<\/title>/.exec(e) || [])[1] || '';
    const pub = (/<published>([^<]+)<\/published>/.exec(e) || [])[1];
    if (v) out.push({ v, title: t.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'"), pub });
  }
  return out;
}

// Quita prefijos del tipo "Pokémon the Series: ... | Episode 12 |" para dejar el título limpio
function cleanTitle(t) {
  const parts = t.split('|').map((s) => s.trim()).filter(Boolean);
  const cand = parts.filter((p) => !/^(pok[eé]mon|episode|episodio|full episode)/i.test(p));
  return (cand[0] || parts[0] || t).trim();
}
function epNumber(t) { const m = /(?:episode|episodio|ep\.?)\s*(\d+)/i.exec(t); return m ? +m[1] : null; }

export async function run(env) {
  const playlists = JSON.parse(env.PLAYLISTS || '{}');
  const { results } = await env.DB.prepare('SELECT video_id, season, ep FROM extra_episodes').all();
  const have = new Set(results.map((r) => r.video_id));
  const maxEp = {};
  for (const e of base.episodes) maxEp[e.s] = Math.max(maxEp[e.s] || 0, e.e);
  for (const r of results) maxEp[r.season] = Math.max(maxEp[r.season] || 0, r.ep);
  const added = [];
  for (const [pl, season] of Object.entries(playlists)) {
    let items;
    try { items = env.YT_API_KEY ? await fromApi(pl, env.YT_API_KEY) : await fromRss(pl); }
    catch (err) { console.log('Fallo en', pl, String(err)); continue; }
    items.sort((a, b) => (a.pos ?? 0) - (b.pos ?? 0) || String(a.pub).localeCompare(String(b.pub)));
    for (const it of items) {
      if (KNOWN.has(it.v) || have.has(it.v)) continue;
      const ep = epNumber(it.title) || (maxEp[season] || 0) + 1;
      maxEp[season] = Math.max(maxEp[season] || 0, ep);
      added.push(env.DB.prepare('INSERT OR IGNORE INTO extra_episodes (video_id, season, ep, title, duration, published_at, added_at) VALUES (?,?,?,?,?,?,?)')
        .bind(it.v, +season, ep, cleanTitle(it.title), it.d || '', it.pub || null, Date.now()));
      have.add(it.v);
    }
  }
  if (added.length) await env.DB.batch(added);
  console.log(`Episodios nuevos guardados: ${added.length}`);
  return added.length;
}

export default {
  async scheduled(event, env, ctx) { ctx.waitUntil(run(env)); },
};
