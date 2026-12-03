// Validation for the booking form.
// The browser uses this for quick feedback. The server runs it again before
// anything is saved, so nothing here is trusted just because the client said so.

export const LEVELS = {
  ol: 'O/L (grade 10 or 11)',
  al: 'A/L (grade 12 or 13)',
};

export const SUBJECTS = {
  ol: { maths: 'Maths', science: 'Science' },
  al: { combined_maths: 'Combined Maths', physics: 'Physics', chemistry: 'Chemistry' },
};

// Morning slots are Saturdays only.
export const SLOTS = {
  '0900': '9.00 am (Saturdays)',
  '1030': '10.30 am (Saturdays)',
  '1600': '4.00 pm',
  '1730': '5.30 pm',
  '1900': '7.00 pm',
};
const MORNING_SLOTS = ['0900', '1030'];

export const LIMITS = { name: 80, email: 120, note: 500 };
export const MAX_DAYS_AHEAD = 56;
export const MIN_SECONDS_ON_PAGE = 3;

const DAY_MS = 24 * 60 * 60 * 1000;
const COLOMBO_OFFSET_MS = 330 * 60 * 1000; // UTC+5.30, no daylight saving

function asText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

// Today's date in Sri Lanka as YYYY-MM-DD.
export function colomboDate(now, addDays = 0) {
  return new Date(now + COLOMBO_OFFSET_MS + addDays * DAY_MS).toISOString().slice(0, 10);
}

// Accepts 0771234567, 077 123 4567, +94 77 123 4567, 94771234567 and so on.
// Returns the number in local 0XXXXXXXXX form, or null.
export function normalisePhone(raw) {
  const compact = asText(raw).replace(/[\s\-().]/g, '');
  let m = compact.match(/^(?:\+94|0094|94)(\d{9})$/);
  if (m) return '0' + m[1];
  m = compact.match(/^0\d{9}$/);
  if (m) return compact;
  m = compact.match(/^7\d{8}$/);
  if (m) return '0' + compact;
  return null;
}

function parseIsoDate(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
  return date;
}

export function validateBooking(input, now = Date.now()) {
  const src = input && typeof input === 'object' ? input : {};
  const errors = {};

  const name = asText(src.name).replace(/\s+/g, ' ');
  if (!name) errors.name = 'Please tell me your name.';
  else if (name.length < 2) errors.name = 'That name looks too short.';
  else if (name.length > LIMITS.name) errors.name = `Please keep the name under ${LIMITS.name} characters.`;

  const phoneRaw = asText(src.phone);
  const phone = normalisePhone(phoneRaw);
  if (!phoneRaw) errors.phone = 'I need a phone or WhatsApp number so I can get back to you.';
  else if (!phone) errors.phone = 'That number does not look right. Try something like 077 123 4567.';

  const email = asText(src.email);
  if (email) {
    if (email.length > LIMITS.email) errors.email = 'That email address is too long.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = 'That email address does not look right. You can also leave it empty.';
  }

  const level = asText(src.level);
  const levelOk = Object.hasOwn(LEVELS, level);
  if (!levelOk) errors.level = 'Please pick O/L or A/L.';

  const subject = asText(src.subject);
  if (!subject) errors.subject = 'Please pick a subject.';
  else if (levelOk && !Object.hasOwn(SUBJECTS[level], subject)) errors.subject = 'I do not teach that subject at this level. Please pick another one.';
  else if (!levelOk && !Object.values(SUBJECTS).some((s) => Object.hasOwn(s, subject))) errors.subject = 'Please pick a subject.';

  const dateText = asText(src.date);
  const date = parseIsoDate(dateText);
  if (!dateText) errors.date = 'Please pick a date.';
  else if (!date) errors.date = 'That date does not look right.';
  else if (dateText < colomboDate(now, 1)) errors.date = 'Please pick a date from tomorrow onwards.';
  else if (dateText > colomboDate(now, MAX_DAYS_AHEAD)) errors.date = 'I only take bookings up to 8 weeks ahead.';
  else if (date.getUTCDay() === 0) errors.date = 'I do not teach on Sundays. Please pick another day.';

  const slot = asText(src.slot);
  if (!Object.hasOwn(SLOTS, slot)) errors.slot = 'Please pick a time.';
  else if (date && !errors.date && MORNING_SLOTS.includes(slot) && date.getUTCDay() !== 6) {
    errors.slot = 'Morning times are only on Saturdays. Pick an afternoon time or a Saturday.';
  }

  // Drop control characters except new lines and tabs.
  const note = asText(src.note).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
  if (note.length > LIMITS.note) errors.note = `Please keep the note under ${LIMITS.note} characters.`;

  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    data: { name, phone, email: email || null, level, subject, date: dateText, slot, note: note || null },
  };
}

// Returns null if the request looks human, otherwise a short reason.
// "website" is the honeypot field. "started" is when the page was loaded.
export function checkSpam(input, now = Date.now()) {
  const src = input && typeof input === 'object' ? input : {};
  if (typeof src.website === 'string' && src.website.trim() !== '') return 'bot';
  if (src.website !== undefined && typeof src.website !== 'string') return 'bot';
  const started = Number(src.started);
  if (!Number.isFinite(started) || started <= 0) return 'too-fast';
  const elapsed = now - started;
  if (elapsed < MIN_SECONDS_ON_PAGE * 1000) return 'too-fast';
  if (elapsed > DAY_MS) return 'stale';
  return null;
}
