import { sha256, toHex } from './crypto.js';

// Counts requests per IP per clock hour in D1.
// Only a salted hash of the IP and the hour is stored, never the IP itself.
// Returns true when the caller is over the limit.
export async function overLimit(db, { scope, ip, limit, salt, now = Date.now() }) {
  const hour = Math.floor(now / 3600000);
  const key = toHex(await sha256(`${scope}|${hour}|${salt || ''}|${ip}`));
  const [, counted] = await db.batch([
    db.prepare('DELETE FROM rate_limits WHERE hour < ?').bind(hour - 1),
    db.prepare(
      'INSERT INTO rate_limits (key, hour, count) VALUES (?, ?, 1) ' +
      'ON CONFLICT(key) DO UPDATE SET count = count + 1 RETURNING count',
    ).bind(key, hour),
  ]);
  const count = counted.results && counted.results[0] ? counted.results[0].count : 1;
  return count > limit;
}
