// Identidad vía Cloudflare Access.
// - Producción: valida el JWT (cabecera Cf-Access-Jwt-Assertion o cookie CF_Authorization)
//   con las claves públicas de https://<ACCESS_TEAM_DOMAIN>/cdn-cgi/access/certs y el AUD.
// - Si ACCESS_TEAM_DOMAIN/ACCESS_AUD no están configurados, SOLO se acepta la cabecera
//   Cf-Access-Authenticated-User-Email cuando ALLOW_INSECURE_DEV="1" (para pruebas locales).
let certCache = { at: 0, keys: null, domain: '' };

const b64urlToBytes = (s) => {
  s = s.replace(/-/g, '+').replace(/_/g, '/');
  const pad = s.length % 4 ? '='.repeat(4 - (s.length % 4)) : '';
  const bin = atob(s + pad);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};
const decodeJson = (part) => JSON.parse(new TextDecoder().decode(b64urlToBytes(part)));

async function getKeys(domain) {
  const now = Date.now();
  if (certCache.keys && certCache.domain === domain && now - certCache.at < 3600_000) return certCache.keys;
  const res = await fetch(`https://${domain}/cdn-cgi/access/certs`);
  if (!res.ok) throw new Error('certs');
  const { keys } = await res.json();
  certCache = { at: now, keys, domain };
  return keys;
}

function getCookie(req, name) {
  const c = req.headers.get('Cookie') || '';
  const m = c.match(new RegExp('(?:^|;\\s*)' + name + '=([^;]+)'));
  return m ? m[1] : null;
}

export async function verifyAccessJwt(token, env) {
  const [h, p, sig] = token.split('.');
  if (!h || !p || !sig) throw new Error('jwt');
  const header = decodeJson(h);
  const payload = decodeJson(p);
  const keys = await getKeys(env.ACCESS_TEAM_DOMAIN);
  const jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk || header.alg !== 'RS256') throw new Error('kid');
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64urlToBytes(sig), new TextEncoder().encode(`${h}.${p}`));
  if (!ok) throw new Error('firma');
  const now = Math.floor(Date.now() / 1000);
  const aud = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!aud.includes(env.ACCESS_AUD)) throw new Error('aud');
  if (payload.exp && payload.exp < now) throw new Error('exp');
  if (payload.iss && payload.iss !== `https://${env.ACCESS_TEAM_DOMAIN}`) throw new Error('iss');
  if (!payload.email) throw new Error('email');
  return String(payload.email).toLowerCase();
}

export async function getUserEmail(request, env) {
  if (env.ACCESS_TEAM_DOMAIN && env.ACCESS_AUD) {
    const token = request.headers.get('Cf-Access-Jwt-Assertion') || getCookie(request, 'CF_Authorization');
    if (!token) return null;
    try { return await verifyAccessJwt(token, env); } catch { return null; }
  }
  if (env.ALLOW_INSECURE_DEV === '1') {
    const e = request.headers.get('Cf-Access-Authenticated-User-Email');
    return e ? e.toLowerCase() : null;
  }
  return null;
}
