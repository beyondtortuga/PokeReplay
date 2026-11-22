export const VIDEO_RE = /^[A-Za-z0-9_-]{11}$/;
export const LISTS = ['watchlist', 'favorites'];

export async function readState(DB, email) {
  const [p, l, s] = await DB.batch([
    DB.prepare('SELECT video_id, position, duration, watched, updated_at FROM progress WHERE email = ?').bind(email),
    DB.prepare('SELECT list, video_id, active, updated_at FROM lists WHERE email = ?').bind(email),
    DB.prepare('SELECT last_video, updated_at FROM user_state WHERE email = ?').bind(email),
  ]);
  const progress = {};
  for (const r of p.results) progress[r.video_id] = { p: r.position, d: r.duration, w: !!r.watched, u: r.updated_at };
  const lists = { watchlist: {}, favorites: {} };
  for (const r of l.results) lists[r.list][r.video_id] = { on: !!r.active, u: r.updated_at };
  const st = s.results[0];
  return { email, progress, lists, last: st ? { v: st.last_video, u: st.updated_at } : null, serverTime: Date.now() };
}
