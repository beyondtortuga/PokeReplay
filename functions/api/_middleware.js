import { getUserEmail } from '../_lib/auth.js';

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });

export async function onRequest(context) {
  const email = await getUserEmail(context.request, context.env);
  if (!email) return json({ error: 'no_autenticado' }, 401);
  if (!context.env.DB) return json({ error: 'sin_base_de_datos' }, 500);
  // El cliente indica para qué cuenta son sus datos; si la sesión de Access es de otra, no se mezclan.
  const claimed = context.request.headers.get('X-PR-Account');
  if (claimed && claimed.toLowerCase() !== email) return json({ error: 'account_mismatch', email }, 409);
  context.data.email = email;
  context.data.json = json;
  try {
    return await context.next();
  } catch (err) {
    return json({ error: 'error_interno' }, 500);
  }
}
