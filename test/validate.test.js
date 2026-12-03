import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateBooking, checkSpam, normalisePhone, colomboDate } from '../public/js/validate.js';

// Wednesday 2 December 2026, 10.00 am in Colombo.
const NOW = Date.UTC(2026, 11, 2, 4, 30);

function good(overrides = {}) {
  return {
    name: 'Sachini Fernando',
    phone: '077 123 4567',
    email: '',
    level: 'ol',
    subject: 'maths',
    date: '2026-12-03', // Thursday
    slot: '1600',
    note: '',
    ...overrides,
  };
}

test('accepts a normal booking and tidies it up', () => {
  const r = validateBooking(good({ name: '  Sachini   Fernando ', note: '  grade 11  ' }), NOW);
  assert.equal(r.ok, true);
  assert.deepEqual(r.data, {
    name: 'Sachini Fernando',
    phone: '0771234567',
    email: null,
    level: 'ol',
    subject: 'maths',
    date: '2026-12-03',
    slot: '1600',
    note: 'grade 11',
  });
});

test('rejects missing required fields with a message for each', () => {
  const r = validateBooking({}, NOW);
  assert.equal(r.ok, false);
  for (const f of ['name', 'phone', 'level', 'subject', 'date', 'slot']) {
    assert.equal(typeof r.errors[f], 'string', `expected an error for ${f}`);
  }
  assert.equal(r.errors.email, undefined);
  assert.equal(r.errors.note, undefined);
});

test('handles junk input without throwing', () => {
  for (const input of [null, undefined, 'hello', 42, [], { name: 5, phone: {}, level: ['ol'] }]) {
    const r = validateBooking(input, NOW);
    assert.equal(r.ok, false);
  }
});

test('phone numbers in common Sri Lankan formats', () => {
  assert.equal(normalisePhone('0771234567'), '0771234567');
  assert.equal(normalisePhone('077-123-4567'), '0771234567');
  assert.equal(normalisePhone('+94 77 123 4567'), '0771234567');
  assert.equal(normalisePhone('94771234567'), '0771234567');
  assert.equal(normalisePhone('0094771234567'), '0771234567');
  assert.equal(normalisePhone('771234567'), '0771234567');
  assert.equal(normalisePhone('(011) 234 5678'), '0112345678');
  assert.equal(normalisePhone('12345'), null);
  assert.equal(normalisePhone('077123456a'), null);
  assert.equal(normalisePhone('+44 20 7946 0958'), null);
});

test('email is optional but checked when given', () => {
  assert.equal(validateBooking(good({ email: 'someone@example.com' }), NOW).ok, true);
  assert.match(validateBooking(good({ email: 'not-an-email' }), NOW).errors.email, /does not look right/);
});

test('subject has to match the level', () => {
  const r = validateBooking(good({ level: 'ol', subject: 'physics' }), NOW);
  assert.match(r.errors.subject, /do not teach that subject at this level/);
  assert.equal(validateBooking(good({ level: 'al', subject: 'physics' }), NOW).ok, true);
  assert.ok(validateBooking(good({ level: 'phd', subject: 'maths' }), NOW).errors.level);
  assert.ok(validateBooking(good({ subject: '__proto__' }), NOW).errors.subject);
});

test('date rules: from tomorrow, up to 8 weeks, no Sundays, real dates only', () => {
  assert.match(validateBooking(good({ date: '2026-12-02' }), NOW).errors.date, /from tomorrow/);
  assert.match(validateBooking(good({ date: '2026-12-01' }), NOW).errors.date, /from tomorrow/);
  assert.match(validateBooking(good({ date: '2026-12-06' }), NOW).errors.date, /Sundays/);
  assert.match(validateBooking(good({ date: '2027-03-01' }), NOW).errors.date, /8 weeks/);
  assert.match(validateBooking(good({ date: '2026-02-30' }), NOW).errors.date, /does not look right/);
  assert.match(validateBooking(good({ date: '03/12/2026' }), NOW).errors.date, /does not look right/);
  assert.equal(validateBooking(good({ date: colomboDate(NOW, 56) }), NOW).ok, true); // a Wednesday
});

test('uses Sri Lanka time for "tomorrow"', () => {
  // 7.00 pm UTC on 2 Dec is already 12.30 am on 3 Dec in Colombo.
  const late = Date.UTC(2026, 11, 2, 19, 0);
  assert.match(validateBooking(good({ date: '2026-12-03' }), late).errors.date, /from tomorrow/);
  assert.equal(validateBooking(good({ date: '2026-12-04' }), late).ok, true);
});

test('time slots: fixed list, mornings only on Saturday', () => {
  assert.match(validateBooking(good({ slot: '1300' }), NOW).errors.slot, /pick a time/);
  assert.match(validateBooking(good({ slot: '0900' }), NOW).errors.slot, /Saturdays/);
  assert.equal(validateBooking(good({ slot: '0900', date: '2026-12-05' }), NOW).ok, true);
});

test('length limits on name and note', () => {
  assert.ok(validateBooking(good({ name: 'A' }), NOW).errors.name);
  assert.ok(validateBooking(good({ name: 'x'.repeat(81) }), NOW).errors.name);
  assert.ok(validateBooking(good({ note: 'x'.repeat(501) }), NOW).errors.note);
  assert.equal(validateBooking(good({ note: 'x'.repeat(500) }), NOW).ok, true);
});

test('control characters are stripped from the note', () => {
  const r = validateBooking(good({ note: 'line one\nline\u0000 two\u0007' }), NOW);
  assert.equal(r.data.note, 'line one\nline two');
});

test('spam check: honeypot and time on page', () => {
  assert.equal(checkSpam({ website: '', started: NOW - 10000 }, NOW), null);
  assert.equal(checkSpam({ started: NOW - 10000 }, NOW), null);
  assert.equal(checkSpam({ website: 'http://spam.example', started: NOW - 10000 }, NOW), 'bot');
  assert.equal(checkSpam({ website: 123, started: NOW - 10000 }, NOW), 'bot');
  assert.equal(checkSpam({ website: '', started: NOW - 1000 }, NOW), 'too-fast');
  assert.equal(checkSpam({ website: '', started: NOW + 60000 }, NOW), 'too-fast');
  assert.equal(checkSpam({ website: '' }, NOW), 'too-fast');
  assert.equal(checkSpam({ website: '', started: 'soon' }, NOW), 'too-fast');
  assert.equal(checkSpam({ website: '', started: NOW - 2 * 86400000 }, NOW), 'stale');
  assert.equal(checkSpam(null, NOW), 'too-fast');
});
