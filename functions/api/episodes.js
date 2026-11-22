// GET /api/episodes → episodios añadidos por el Worker mensual (tabla extra_episodes)
export async function onRequestGet({ env, data }) {
  const { results } = await env.DB.prepare(
    'SELECT video_id AS v, season AS s, ep AS e, title AS t, duration AS d, published_at AS pub, added_at AS added FROM extra_episodes ORDER BY season, ep'
  ).all();
  return data.json({ episodes: results });
}
