# tutor-booking

This is a small demo site for a made-up private tutor in Sri Lanka. It has one page about the tutor and a booking form that actually works: the request goes to a serverless function, gets checked, and is saved in a database that the tutor can read on a private admin page.

I made it to show how I'd build a simple booking flow for a small business. A lot of tutors, salons and small clinics here still take bookings over WhatsApp with nothing written down anywhere. This is the smallest useful step up from that, without paying for a booking platform.

The tutor, Dilani Wickramasinghe, is not a real person. The site says so in the footer.

Screenshot: (to be added)

## How it works

The page is plain HTML, CSS and a little vanilla JavaScript. No framework and no build step. The form checks its own fields in the browser so people get quick, plain error messages next to the field that needs fixing, and the messages are announced to screen readers.

When the form is sent, it goes as JSON to a Cloudflare Pages Function at `/api/book`. The function doesn't trust anything the browser did. It runs the same validation again (the rules live in one file, `public/js/validate.js`, which both sides use), checks a hidden honeypot field that only bots fill in, and checks that the page was open for at least a few seconds before the form was sent. It also counts requests per IP per hour. The IP itself is never stored, only a salted SHA-256 hash of it together with the hour, and old counts are cleared as new ones come in.

If everything is fine, the request is saved in a Cloudflare D1 database (SQLite under the hood) with a parameterised insert. The schema is two small tables, in `migrations/0001_create_tables.sql`.

The tutor sees requests at `/admin`, newest first. The password comes from a secret called `ADMIN_PASSWORD`. There is no default password. If the secret isn't set, or is shorter than 12 characters, the admin page refuses to load at all. The password is compared in constant time, and a correct password sets a signed cookie that lasts 30 minutes (HttpOnly, Secure, SameSite=Strict). Login attempts are rate limited the same way as the form. Everything shown on the admin page is HTML-escaped, and the page runs no JavaScript.

Every response sets a Content-Security-Policy, X-Content-Type-Options and Referrer-Policy. Static files get theirs from `public/_headers`, and the functions set their own.

## Running it locally

You need Node 20 or newer.

1. Clone the repo and install Wrangler, the only dependency:

   ```
   npm install
   ```

2. Start everything:

   ```
   npm run dev
   ```

   The first time, this creates a `.dev.vars` file with a random admin password, sets up a local D1 database, adds a few sample bookings, and starts the site at http://localhost:8788. Wrangler may ask you to confirm the migration, just say yes.

3. Open http://localhost:8788/admin and sign in with the password from `.dev.vars`.

To run the tests (they cover the validation rules and the small security helpers, using Node's built-in test runner):

```
npm test
```

## Deploying on Cloudflare Pages

1. Log in to Cloudflare from the terminal:

   ```
   npx wrangler login
   ```

2. Create the D1 database:

   ```
   npx wrangler d1 create tutor-booking
   ```

   Copy the `database_id` it prints into `wrangler.toml`, replacing the zeros.

3. Create the tables in the real database:

   ```
   npm run db:remote
   ```

4. Create the Pages project and deploy:

   ```
   npx wrangler pages project create tutor-booking
   npm run deploy
   ```

5. Set the secrets. Use a long password you don't use anywhere else:

   ```
   npx wrangler pages secret put ADMIN_PASSWORD
   npx wrangler pages secret put IP_HASH_SALT
   ```

   `IP_HASH_SALT` can be any long random string. Redeploy after setting secrets so they're picked up.

You can also connect the GitHub repo in the Cloudflare dashboard instead of deploying from the terminal. In that case set the build output directory to `public`, leave the build command empty, add the D1 binding as `DB`, and add the two secrets under the project's settings.

## What this demo doesn't do

It's a demo, so I kept it small on purpose. For a real client I would change a few things.

- Nobody gets told about a new booking. The tutor has to open the admin page. For a real client I'd send a WhatsApp or email notification when a request comes in, and probably a confirmation to the parent too.
- It doesn't know the tutor's calendar. Two people can ask for the same slot and nothing stops them. A real version would check for clashes and only show free times.
- There are no payments or deposits.
- The admin login is one shared password. That's fine for a single tutor, but a real version should have proper accounts, ideally behind something like Cloudflare Access, plus a way to mark requests as confirmed or done.
- The spam protection is basic. It stops lazy bots, not determined ones. If spam became a problem I'd look at Cloudflare Turnstile.
- The form needs JavaScript to send. I decided that was acceptable here because the time-on-page check depends on it.
- There's no way to delete old requests from the admin page yet, so personal details stay in the database until someone removes them by hand. A real client would need a retention rule for that.
