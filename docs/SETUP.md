# Setup: connecting the admin to a free Neon database

The admin runs on **plain PostgreSQL** with its own sign-in. No Supabase is needed. The public site works without any of this: it shows the calculated "Approx." prayer start times until published times exist in the database.

These steps involve the owner's accounts and one secret, so the owner (or Muse acting in his own browser/connector) carries them out. No password ever goes through chat, git or this repo.

## 1. Database: Neon from the Vercel Marketplace (free)
1. Vercel → project **jamiamasjid** → **Storage** → **Create Database** → **Neon** (Free plan; region closest to India, e.g. Singapore `aws-ap-southeast-1`).
2. Connect it to the **Production** environment (Preview/Development optional).
3. Vercel then sets `DATABASE_URL` (and `POSTGRES_URL` etc.) on the project automatically. The app reads `DATABASE_URL`, or `POSTGRES_URL` if that is all there is.
4. **Sharing an existing database (current setup):** the project is connected to Habeeb's existing Neon database `habeeb-db`, which the Habeeb Restaurant app also uses. Because that connection was added with the prefix `HABEEB_DB`, Vercel created `HABEEB_DB_DATABASE_URL`, `HABEEB_DB_POSTGRES_URL` … instead of `DATABASE_URL`. The app accepts, in this order: `DATABASE_URL`, `POSTGRES_URL`, `HABEEB_DB_DATABASE_URL`, `HABEEB_DB_POSTGRES_URL` (pooled URLs; see `src/lib/db/runner.ts`).
   - Every Jamia object lives in its own schemas — `jamia` (site data), `jamia_auth` (accounts, sessions), `jamia_storage` (uploaded files), `jamia_meta` (migration log) — and its own roles `jamia_anon`, `jamia_authenticated`, `jamia_service_role`. The migrations never create, alter or grant anything in `public`, where the restaurant's tables (`orders`, `sales`, `sessions`, `settings`, `stock`, `submissions`) live. `tests/db/shared-database.test.ts` proves this.
   - Both apps share Neon's free 0.5 GB of storage.

Any other PostgreSQL 15+ database works the same way: set `DATABASE_URL` yourself.

## 2. Schema: created automatically
- On the first admin request after a deploy, the app applies `db/migrations/*.sql` in order, then `db/seed.sql`. It does this in one transaction under an advisory lock, so parallel cold starts are safe.
- Each migration runs once, recorded in `jamia_meta.schema_migrations`. The seed (role templates and empty settings, **no** people, times or money) is re-run only when it changes.
- To run the same thing by hand from your own computer:
  ```bash
  DATABASE_URL='postgres://…' npm run db:migrate
  ```
  It is safe to repeat; it prints "Database is already up to date."
- `0000_platform.sql` creates the roles (`jamia_anon`, `jamia_authenticated`, `jamia_service_role`, no login, no BYPASSRLS) and the `jamia`, `jamia_auth` and `jamia_storage` schemas that the security rules use. The database owner (Neon's default role) needs the CREATEROLE privilege, which Neon's default role has.

## 3. Environment variables (Vercel → Settings → Environment Variables, Production)
| Name | Where it comes from | Secret? |
|---|---|---|
| `DATABASE_URL` | set automatically by the Neon integration | **YES — server only** |
| `ADMIN_SETUP_TOKEN` | you generate it: at least 24 random characters (e.g. `openssl rand -base64 32`) | **YES — server only, never `NEXT_PUBLIC_`, never in chat or git** |
| `NEXT_PUBLIC_SITE_URL` | the live URL, no trailing slash | no |

After adding or changing variables, **redeploy** (Vercel → Deployments → ⋯ → Redeploy). Variables only reach new deployments.

## 4. First Super Admin: `/admin/setup` (once, in the browser)
1. Open `https://<site>/admin/setup`.
2. Paste the `ADMIN_SETUP_TOKEN` value. The username is fixed to **`jmsuperadmin`**.
3. Type a display name and **your own password** twice (12+ characters, upper + lower case, a number, not containing the username). It is hashed with scrypt on the server and never stored in plain text.
4. **Create Super Admin**, then sign in at `/admin/login`.

The page works only while the database has **no accounts at all** and the token matches (compared in constant time, 5 attempts per 15 minutes per IP). After the first account exists it switches itself off for good, even with the right token. You may then delete `ADMIN_SETUP_TOKEN`.

Recommended right after: User Management → your account → tick **Require two-step verification** → sign out and in → scan the QR code with an authenticator app (Google Authenticator, Microsoft Authenticator, Aegis…).

### Add another administrator

Sign in at `/admin/login` as a Super Admin. Choose **Add administrator** on the dashboard or **User Management → Create administrator**. Enter a name, username and temporary password. Choose a designation, review its permissions, then check the account status before saving. Give the temporary password to the staff member privately. They must replace it at first sign-in.

If the login page offers first-time setup, the connected database has no accounts. If you already created one, check that the deployment points at the intended database before starting setup again.

## 5. How sign-in works
- Username + password. Passwords are hashed with scrypt (Node's built-in crypto, no native packages).
- A successful sign-in creates a row in `jamia_auth.sessions`. The browser gets only a random token in an **HttpOnly, Secure, SameSite=Lax** cookie (`jm_admin_session`); the database stores just its SHA-256. Sessions expire after 12 hours. Sign-out, suspension, password reset and "sign out everywhere" delete them at once.
- Login attempts are rate-limited per IP and per username (in the database).
- New accounts must change their temporary password before anything else.
- Two-step verification is TOTP (RFC 6238, 30 s, ±1 step, a code cannot be reused). Accounts marked "Require two-step verification" get only a limited (aal1) session until they enter a code. The database rules require aal2 for those accounts.
- Every permission is checked in the server code **and** again by PostgreSQL (row-level security + guard triggers), using the signed-in user's identity set per transaction.

## 5b. Uploads (photos, receipts)
Files are stored in the same Postgres database (table `jamia_storage.objects`) and served through `/api/files/…`, which re-checks permission on every request:
- unpublished photos and receipts are visible only to staff with permission;
- published gallery photos are public.

Limits:
- 5 MB per file in the database rules; **on Vercel keep files under about 4 MB** (Vercel's request-body limit is 4.5 MB);
- JPEG/PNG/WebP for photos; JPEG/PNG/WebP/PDF for receipts;
- Neon's free plan has 0.5 GB of storage in total, so resize photos before uploading.

The photos already in `public/media` are part of the site and unaffected.

## 6. Other accounts
Create them in Admin → User Management. Each one gets:
- a role template;
- a temporary password, which must be changed at first sign-in.

Adjust each person's permissions in Admin → Permissions.

## 6b. Prayer timings (Admin → Prayer Timings)
- **Prayer timetables**: one row per period (e.g. "December 2026", valid 1–31 Dec). Enter Adhan and Jamaat in IST, 24-hour. Leave a time empty if it is not confirmed; the site then shows the calculated start time labelled "Approx." (Karachi method, Hanafi Asr). Jamaat and Jumu'ah are never estimated.
- Publishing needs the Approve and Publish permissions. A "Publish at" time hides it until then. A Ramadan timetable wins over a regular one on the same dates; otherwise the one with the latest "valid from" wins.
- **One-day changes**: change one prayer on one date (Eid, a moved Jamaat) without editing the timetable. Only published changes show.
- Jamaat cannot be earlier than Adhan; the form refuses it.

## 7. Content the committee must supply
Admin → Prayer Times, Content, Gallery, Donations settings. See docs/UNVERIFIED-CONTENT.md.

## Publishing website content

- In Website Content, use **home** or **about** for blocks on those pages, **banner** for a site-wide notice, or **page** for a shareable URL such as `/en/info/visitor-guide`.
- Use **seo** with a route slug such as `home`, `about`, `prayer-times` or `info-visitor-guide` to set the search title and description. Publish each language separately.
- Translation keys match existing interface labels, for example `prayer.title`. A changed public translation requires Approve and Publish permissions.
- The About page shows committee members' names and positions once consent and publication are recorded.
- The Donate page shows aggregate figures from approved, published reports when the public financial summary setting is enabled.

## Backups and restore
- Neon keeps a short restore window on the free plan (point-in-time restore). Check the current limits on Neon's pricing page.
- To restore: Neon console → Branches → Restore. This replaces the data, so export the audit log and finance CSVs first (Admin → Reports / Audit Logs → Export).
- Uploaded files live in the database, so they are included in Neon's restore history.
- For an independent copy: `pg_dump "$DATABASE_URL" > backup.sql` from your own computer.

## Before going live: test against the real database
These have been tested end to end in a browser against a real PostgreSQL wire-protocol server (PGlite socket server), but **not yet on Neon itself**:
- auto-migration, `/admin/setup`, sign-in, wrong password, sign-out;
- TOTP enrolment and challenge;
- creating an Editor, forced password change, the Editor's module access.

Not yet tested anywhere except the PGlite unit/DB tests:
- record + verify a donation as two different people;
- a receipt upload;
- photo upload → publish (should be refused until permission = granted);
- suspend / reactivate a user, temporary-password reset.

After connecting Neon, do each of these once and check the audit log.

## Running the real-database browser test yourself
With an **empty** database:
```bash
DATABASE_URL='postgres://…' ADMIN_SETUP_TOKEN='any-24+-char-local-value' npm run build && \
DATABASE_URL='postgres://…' ADMIN_SETUP_TOKEN='…' npx next start -p 3200 &
E2E_LIVE_DB=1 E2E_BASE_URL=http://localhost:3200 DATABASE_URL='postgres://…' ADMIN_SETUP_TOKEN='…' npx playwright test e2e/live-db.spec.ts
```
