// Prueba de la validación del JWT de Access con una clave RSA generada al vuelo y certs simulados.
// Uso: node tests/auth-jwt.test.mjs
import assert from 'node:assert';
import { getUserEmail } from '../functions/_lib/auth.js';
const { publicKey, privateKey } = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const jwk = { ...(await crypto.subtle.exportKey('jwk', publicKey)), kid: 'k1' };
globalThis.fetch = async (u) => { assert.equal(u, 'https://equipo.cloudflareaccess.com/cdn-cgi/access/certs'); return { ok: true, json: async () => ({ keys: [jwk] }) }; };
const b64 = (o) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
async function token(payload) {
  const h = b64({ alg: 'RS256', kid: 'k1' }), p = b64(payload);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', privateKey, new TextEncoder().encode(h + '.' + p));
  return h + '.' + p + '.' + Buffer.from(sig).toString('base64url');
}
const env = { ACCESS_TEAM_DOMAIN: 'equipo.cloudflareaccess.com', ACCESS_AUD: 'aud123' };
const now = Math.floor(Date.now() / 1000);
const good = { aud: ['aud123'], email: 'Ittai@Example.com', exp: now + 600, iss: 'https://equipo.cloudflareaccess.com' };
const req = (t, extra = {}) => new Request('https://x/api/me', { headers: { 'Cf-Access-Jwt-Assertion': t, ...extra } });
assert.equal(await getUserEmail(req(await token(good)), env), 'ittai@example.com');
assert.equal(await getUserEmail(new Request('https://x', { headers: { Cookie: 'a=1; CF_Authorization=' + await token(good) } }), env), 'ittai@example.com');
assert.equal(await getUserEmail(req(await token({ ...good, aud: ['otro'] })), env), null);
assert.equal(await getUserEmail(req(await token({ ...good, exp: now - 10 })), env), null);
const t = await token(good); const forged = t.split('.'); forged[1] = b64({ ...good, email: 'malo@x.com' });
assert.equal(await getUserEmail(req(forged.join('.')), env), null);
// Con Access configurado, la cabecera de correo sola NO basta
assert.equal(await getUserEmail(new Request('https://x', { headers: { 'Cf-Access-Authenticated-User-Email': 'a@b.c' } }), env), null);
// Sin configurar y sin ALLOW_INSECURE_DEV → rechaza
assert.equal(await getUserEmail(new Request('https://x', { headers: { 'Cf-Access-Authenticated-User-Email': 'a@b.c' } }), {}), null);
console.log('OK JWT de Access: válido, cookie, AUD incorrecto, caducado, firma alterada, cabecera sola y sin configurar');
