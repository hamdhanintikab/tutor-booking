// Response helpers for the Pages Functions.
// The _headers file only covers static files, so function responses set their own.

const COMMON = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Cache-Control': 'no-store',
};

const API_CSP = "default-src 'none'; frame-ancestors 'none'";
const PAGE_CSP = "default-src 'none'; style-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'";

export function json(body, status = 200, extra = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...COMMON,
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Security-Policy': API_CSP,
      'Referrer-Policy': 'no-referrer',
      ...extra,
    },
  });
}

export function html(body, status = 200, extra = {}) {
  return new Response(body, {
    status,
    headers: {
      ...COMMON,
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': PAGE_CSP,
      'Referrer-Policy': 'no-referrer',
      'X-Robots-Tag': 'noindex, nofollow',
      ...extra,
    },
  });
}

export function redirect(location, extra = {}) {
  return new Response(null, {
    status: 303,
    headers: { ...COMMON, Location: location, ...extra },
  });
}

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value).replace(/[&<>"']/g, (c) => ESCAPES[c]);
}

export function clientIp(request) {
  return request.headers.get('CF-Connecting-IP') || 'local';
}
