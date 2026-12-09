const accessCookie = '__Host-decisions-access';
const sessionSeconds = 60 * 60;
const encoder = new TextEncoder();

async function sessionKey(secret) {
  return crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

export async function redeemAccessCode(env, input, now = Date.now()) {
  const code = env.ACCESS_CODE?.trim();
  const secret = env.ACCESS_CODE_SESSION_SECRET;
  if (!code || !secret || typeof input !== 'string' || input.trim() !== code) return null;
  const expiry = now + sessionSeconds * 1000;
  const bytes = await crypto.subtle.sign('HMAC', await sessionKey(secret), encoder.encode(`${expiry}.${code}`));
  const signature = Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
  return `${accessCookie}=${expiry}.${signature}; Path=/; Max-Age=${sessionSeconds}; HttpOnly; Secure; SameSite=Lax`;
}

export async function hasAccessSession(env, cookie, now = Date.now()) {
  const code = env.ACCESS_CODE?.trim();
  const secret = env.ACCESS_CODE_SESSION_SECRET;
  if (!code || !secret || !cookie) return false;
  const value = cookie.split(';').map(part => part.trim()).find(part => part.startsWith(`${accessCookie}=`));
  const match = /^(\d{1,13})\.([a-f0-9]{64})$/.exec(value?.slice(accessCookie.length + 1) ?? '');
  if (!match || Number(match[1]) <= now) return false;
  const signature = Uint8Array.from(match[2].match(/../g), pair => Number.parseInt(pair, 16));
  return crypto.subtle.verify('HMAC', await sessionKey(secret), signature, encoder.encode(`${match[1]}.${code}`));
}
