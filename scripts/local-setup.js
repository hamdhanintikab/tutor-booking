// Creates .dev.vars for local dev the first time, with a random admin password.
// Does nothing if the file already exists.
import { existsSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';

const file = new URL('../.dev.vars', import.meta.url);

if (existsSync(file)) {
  console.log('.dev.vars already exists, leaving it alone.');
} else {
  const password = randomBytes(12).toString('base64url');
  const salt = randomBytes(16).toString('hex');
  writeFileSync(file, `ADMIN_PASSWORD=${password}\nIP_HASH_SALT=${salt}\n`, { mode: 0o600 });
  console.log('Created .dev.vars with a random admin password for local use.');
  console.log('Open .dev.vars to see it. Sign in at http://localhost:8788/admin');
}
