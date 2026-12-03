import { LEVELS, SUBJECTS, SLOTS } from '../public/js/validate.js';
import { html, redirect, escapeHtml as e, clientIp } from '../lib/http.js';
import { passwordMatches, makeSessionToken, verifySessionToken } from '../lib/crypto.js';
import { overLimit } from '../lib/ratelimit.js';

const COOKIE = 'tb_admin';
const SESSION_SECONDS = 30 * 60;
const MIN_PASSWORD_LENGTH = 12;
const LOGIN_TRIES_PER_HOUR = 10;

function page(title, body) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${e(title)}</title>
<link rel="stylesheet" href="/styles.css">
</head>
<body class="admin">
<main>
${body}
</main>
</body>
</html>`;
}

function passwordConfigured(env) {
  return typeof env.ADMIN_PASSWORD === 'string' && env.ADMIN_PASSWORD.length >= MIN_PASSWORD_LENGTH;
}

function notConfigured() {
  return html(page('Admin not available', `
<h1>Admin is not set up</h1>
<p>The ADMIN_PASSWORD secret is missing or shorter than ${MIN_PASSWORD_LENGTH} characters, so this page will not load. Set it in Cloudflare (or in .dev.vars when running locally) and try again.</p>`), 503);
}

function loginPage(message = '', status = 200) {
  const error = message
    ? `<p class="form-status" role="alert" id="login-error">${e(message)}</p>`
    : '';
  return html(page('Sign in', `
<h1>Bookings</h1>
<form class="login" method="post" action="/admin">
  ${error}
  <div class="field">
    <label for="password">Password</label>
    <input id="password" name="password" type="password" autocomplete="current-password" required${message ? ' aria-invalid="true" aria-describedby="login-error"' : ''}>
  </div>
  <button type="submit">Sign in</button>
</form>`), status);
}

function readCookie(request, name) {
  const header = request.headers.get('Cookie') || '';
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return null;
}

function sessionCookie(value, maxAge) {
  return `${COOKIE}=${value}; Path=/admin; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Strict`;
}

// Stored times are UTC from SQLite. Show them in Sri Lanka time.
function colomboTime(sqliteUtc) {
  const t = new Date(String(sqliteUtc).replace(' ', 'T') + 'Z');
  if (Number.isNaN(t.getTime())) return String(sqliteUtc);
  return new Date(t.getTime() + 330 * 60000).toISOString().slice(0, 16).replace('T', ' ');
}

function label(map, key) {
  return map && Object.hasOwn(map, key) ? map[key] : key;
}

function renderRequest(row) {
  const subject = label(SUBJECTS[row.level], row.subject);
  const intl = '94' + String(row.phone).replace(/^0/, '');
  return `<li>
  <p class="when">Received ${e(colomboTime(row.created_at))}</p>
  <p class="who">${e(row.name)}</p>
  <dl>
    <dt>Phone</dt><dd><a href="tel:${e(row.phone)}">${e(row.phone)}</a> (<a href="https://wa.me/${e(intl)}">WhatsApp</a>)</dd>
    ${row.email ? `<dt>Email</dt><dd><a href="mailto:${e(row.email)}">${e(row.email)}</a></dd>` : ''}
    <dt>Level</dt><dd>${e(label(LEVELS, row.level))}</dd>
    <dt>Subject</dt><dd>${e(subject)}</dd>
    <dt>Wants</dt><dd>${e(row.preferred_date)}, ${e(label(SLOTS, row.slot))}</dd>
    ${row.note ? `<dt>Note</dt><dd class="note">${e(row.note)}</dd>` : ''}
  </dl>
</li>`;
}

async function listPage(env) {
  let rows = [];
  if (env.DB) {
    const res = await env.DB.prepare(
      'SELECT id, created_at, name, phone, email, level, subject, preferred_date, slot, note ' +
      'FROM bookings ORDER BY created_at DESC, id DESC LIMIT 200',
    ).all();
    rows = res.results || [];
  }
  const list = rows.length
    ? `<ol class="requests">${rows.map(renderRequest).join('\n')}</ol>`
    : '<p>No booking requests yet.</p>';
  return html(page('Bookings', `
<div class="admin-bar">
  <h1>Booking requests</h1>
  <form method="post" action="/admin">
    <input type="hidden" name="action" value="logout">
    <button type="submit" class="secondary">Sign out</button>
  </form>
</div>
<p>Newest first. Showing ${rows.length}${rows.length === 200 ? ' (the latest 200)' : ''}.</p>
${list}`));
}

// Only accept form posts that come from this site.
function sameOrigin(request) {
  const origin = request.headers.get('Origin');
  if (!origin) return true;
  return origin === new URL(request.url).origin;
}

export async function onRequestGet({ request, env }) {
  if (!passwordConfigured(env)) return notConfigured();
  const signedIn = await verifySessionToken(readCookie(request, COOKIE), env.ADMIN_PASSWORD, Date.now());
  if (!signedIn) return loginPage();
  return listPage(env);
}

export async function onRequestPost({ request, env }) {
  if (!passwordConfigured(env)) return notConfigured();
  if (!sameOrigin(request)) return loginPage('Please sign in from this page.', 403);

  let form;
  try {
    form = await request.formData();
  } catch {
    return loginPage('That did not work. Please try again.', 400);
  }

  if (form.get('action') === 'logout') {
    return redirect('/admin', { 'Set-Cookie': sessionCookie('', 0) });
  }

  const now = Date.now();
  if (env.DB) {
    const limited = await overLimit(env.DB, {
      scope: 'login', ip: clientIp(request), limit: LOGIN_TRIES_PER_HOUR, salt: env.IP_HASH_SALT, now,
    });
    if (limited) return loginPage('Too many tries. Please wait an hour and try again.', 429);
  }

  const given = form.get('password');
  const ok = typeof given === 'string' && await passwordMatches(given, env.ADMIN_PASSWORD);
  if (!ok) return loginPage('That password is not right.', 401);

  const token = await makeSessionToken(env.ADMIN_PASSWORD, now, SESSION_SECONDS);
  return redirect('/admin', { 'Set-Cookie': sessionCookie(token, SESSION_SECONDS) });
}
