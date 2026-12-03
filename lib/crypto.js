// Small helpers on top of Web Crypto. Works in Workers and in Node.

const encoder = new TextEncoder();

export function toHex(bytes) {
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function sha256(text) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(text)));
}

// Compares two byte arrays without stopping at the first difference.
export function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

// Hashing both sides first means the comparison always runs over 32 bytes,
// so the time taken says nothing about the length of the real password.
export async function passwordMatches(given, expected) {
  const [a, b] = await Promise.all([sha256(String(given)), sha256(String(expected))]);
  return timingSafeEqual(a, b);
}

async function hmac(secret, message) {
  const key = await crypto.subtle.importKey(
    'raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
  );
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(message)));
}

// Session token is "expiry.signature". No session table needed.
// It is signed with the admin password, so changing the password logs everyone out.
export async function makeSessionToken(secret, now, ttlSeconds) {
  const expires = Math.floor(now / 1000) + ttlSeconds;
  const sig = toHex(await hmac(secret, `admin-session:${expires}`));
  return `${expires}.${sig}`;
}

export async function verifySessionToken(token, secret, now) {
  if (typeof token !== 'string') return false;
  const m = /^(\d{1,12})\.([0-9a-f]{64})$/.exec(token);
  if (!m) return false;
  const expires = Number(m[1]);
  if (expires <= Math.floor(now / 1000)) return false;
  const expected = toHex(await hmac(secret, `admin-session:${expires}`));
  return timingSafeEqual(encoder.encode(m[2]), encoder.encode(expected));
}
