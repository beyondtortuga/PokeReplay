// Prueba del Worker mensual con fetch y D1 simulados (sin red).
// Uso: wrangler deploy --dry-run --outdir /tmp/wbuild (en workers/episodios-nuevos) && node tests/worker-cron.test.mjs /tmp/wbuild/index.js
import assert from 'node:assert';
const mod = await import(process.argv[2]);
const rows = [];
const DB = {
  prepare(sql) { return { sql, bind(...a) { this.a = a; return this; }, async all() { return { results: rows.map(r => ({ video_id: r[0], season: r[1], ep: r[2] })) }; } }; },
  async batch(st) { for (const s of st) if (/INSERT/.test(s.sql) && !rows.find(r => r[0] === s.a[0])) rows.push(s.a); },
};
globalThis.fetch = async (u) => ({ ok: true, text: async () => `<feed>
<entry><yt:videoId>z3hMX65Khtg</yt:videoId><title>ya conocido</title><published>2020-01-01</published></entry>
<entry><yt:videoId>NEWvid00001</yt:videoId><title>Pokémon: DP Galactic Battles | Episode 1 | Losing Its Lustrous!</title><published>2026-11-01T00:00:00Z</published></entry>
<entry><yt:videoId>NEWvid00002</yt:videoId><title>Another One &amp; More</title><published>2026-11-02T00:00:00Z</published></entry>
</feed>` });
const n = await mod.run({ DB, PLAYLISTS: '{"PLtest": 12}' });
assert.equal(n, 2);
assert.deepEqual(rows.map(r => [r[0], r[1], r[2], r[3]]), [['NEWvid00001', 12, 1, 'Losing Its Lustrous!'], ['NEWvid00002', 12, 2, 'Another One & More']]);
const n2 = await mod.run({ DB, PLAYLISTS: '{"PLtest": 12}' });
assert.equal(n2, 0, 'no duplica');
console.log('OK worker cron: inserta 2 nuevos, ignora conocidos y no duplica');
