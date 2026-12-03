import { test } from 'node:test';
import assert from 'node:assert/strict';
import { escapeHtml } from '../lib/http.js';
import { passwordMatches, makeSessionToken, verifySessionToken } from '../lib/crypto.js';

test('escapeHtml escapes the characters that matter', () => {
  assert.equal(escapeHtml(`<script>alert("x")</script> & 'y'`),
    '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;y&#39;');
  assert.equal(escapeHtml(null), '');
  assert.equal(escapeHtml(42), '42');
});

test('password check', async () => {
  assert.equal(await passwordMatches('correct horse battery', 'correct horse battery'), true);
  assert.equal(await passwordMatches('correct horse batterz', 'correct horse battery'), false);
  assert.equal(await passwordMatches('', 'correct horse battery'), false);
});

test('session tokens expire and are tied to the password', async () => {
  const now = Date.UTC(2026, 11, 2);
  const token = await makeSessionToken('first-password-123', now, 1800);
  assert.equal(await verifySessionToken(token, 'first-password-123', now + 60000), true);
  assert.equal(await verifySessionToken(token, 'first-password-123', now + 1801000), false);
  assert.equal(await verifySessionToken(token, 'other-password-456', now), false);

  const [exp, sig] = token.split('.');
  assert.equal(await verifySessionToken(`${Number(exp) + 9999}.${sig}`, 'first-password-123', now), false);
  assert.equal(await verifySessionToken('garbage', 'first-password-123', now), false);
  assert.equal(await verifySessionToken(null, 'first-password-123', now), false);
});
