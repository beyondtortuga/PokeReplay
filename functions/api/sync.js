// POST /api/sync  { progress: {vid:{p,d,w,u}}, lists: {watchlist:{vid:{on,u}}, favorites:{...}}, last: {v,u} }
// Fusión "gana la escritura más reciente" (updated_at) por episodio. Devuelve el estado completo.
import { readState, VIDEO_RE, LISTS } from '../_lib/state.js';

const num = (x, max) => (Number.isFinite(+x) ? Math.max(0, Math.min(+x, max)) : 0);
const ts = (x) => { const n = Math.floor(+x); return Number.isFinite(n) && n > 0 ? Math.min(n, Date.now() + 60_000) : Date.now(); };

export async function onRequestPost({ request, env, data }) {
  let body;
  try { body = await request.json(); } catch { return data.json({ error: 'json_invalido' }, 400); }
  const { email } = data;
  const DB = env.DB;
  const stmts = [];

  const prog = body && typeof body.progress === 'object' && body.progress ? body.progress : {};
  for (const [vid, it] of Object.entries(prog).slice(0, 2000)) {
    if (!VIDEO_RE.test(vid) || !it) continue;
    stmts.push(DB.prepare(
      `INSERT INTO progress (email, video_id, position, duration, watched, updated_at) VALUES (?,?,?,?,?,?)
       ON CONFLICT(email, video_id) DO UPDATE SET position=excluded.position, duration=excluded.duration,
         watched=excluded.watched, updated_at=excluded.updated_at WHERE excluded.updated_at >= progress.updated_at`
    ).bind(email, vid, num(it.p, 36000), num(it.d, 36000), it.w ? 1 : 0, ts(it.u)));
  }
  const lists = body && typeof body.lists === 'object' && body.lists ? body.lists : {};
  for (const list of LISTS) {
    for (const [vid, it] of Object.entries(lists[list] || {}).slice(0, 2000)) {
      if (!VIDEO_RE.test(vid) || !it) continue;
      stmts.push(DB.prepare(
        `INSERT INTO lists (email, list, video_id, active, updated_at) VALUES (?,?,?,?,?)
         ON CONFLICT(email, list, video_id) DO UPDATE SET active=excluded.active, updated_at=excluded.updated_at
         WHERE excluded.updated_at >= lists.updated_at`
      ).bind(email, list, vid, it.on ? 1 : 0, ts(it.u)));
    }
  }
  const last = body && body.last;
  if (last && VIDEO_RE.test(last.v || '')) {
    stmts.push(DB.prepare(
      `INSERT INTO user_state (email, last_video, updated_at) VALUES (?,?,?)
       ON CONFLICT(email) DO UPDATE SET last_video=excluded.last_video, updated_at=excluded.updated_at
       WHERE excluded.updated_at >= user_state.updated_at`
    ).bind(email, last.v, ts(last.u)));
  }
  for (let i = 0; i < stmts.length; i += 100) await DB.batch(stmts.slice(i, i + 100));
  return data.json(await readState(DB, email));
}
