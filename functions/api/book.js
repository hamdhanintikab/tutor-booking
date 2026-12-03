import { validateBooking, checkSpam } from '../../public/js/validate.js';
import { json, clientIp } from '../../lib/http.js';
import { overLimit } from '../../lib/ratelimit.js';

const MAX_BODY = 8 * 1024;
const PER_HOUR = 5;

export async function onRequestPost({ request, env }) {
  const now = Date.now();

  if (!env.DB) {
    return json({ error: 'Bookings are not set up on this server yet.' }, 503);
  }

  // Requiring JSON also means a plain cross-site form post cannot reach this.
  const type = request.headers.get('Content-Type') || '';
  if (!type.toLowerCase().startsWith('application/json')) {
    return json({ error: 'Please send the form from the booking page.' }, 415);
  }

  let body;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY) return json({ error: 'That request is too large.' }, 413);
    body = JSON.parse(text);
  } catch {
    return json({ error: 'That request could not be read. Please reload the page and try again.' }, 400);
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return json({ error: 'That request could not be read. Please reload the page and try again.' }, 400);
  }

  const spam = checkSpam(body, now);
  if (spam === 'bot') {
    // Look like it worked so the bot moves on, but keep nothing.
    return json({ ok: true }, 201);
  }
  if (spam === 'too-fast') {
    return json({ error: 'That was very quick. Please wait a few seconds and send it again.' }, 400);
  }
  if (spam === 'stale') {
    return json({ error: 'This page has been open for a long time. Please reload it and try again.' }, 400);
  }

  const limited = await overLimit(env.DB, {
    scope: 'book', ip: clientIp(request), limit: PER_HOUR, salt: env.IP_HASH_SALT, now,
  });
  if (limited) {
    return json({ error: 'There have been a lot of requests from your connection in the last hour. Please try again later.' }, 429);
  }

  const result = validateBooking(body, now);
  if (!result.ok) {
    return json({ error: 'Some details need fixing.', errors: result.errors }, 400);
  }

  const d = result.data;
  try {
    await env.DB.prepare(
      'INSERT INTO bookings (name, phone, email, level, subject, preferred_date, slot, note) ' +
      'VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    ).bind(d.name, d.phone, d.email, d.level, d.subject, d.date, d.slot, d.note).run();
  } catch {
    return json({ error: 'Something went wrong saving your request. Please try again in a few minutes.' }, 500);
  }

  return json({ ok: true }, 201);
}
