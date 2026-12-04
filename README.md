# Jamia Masjid, Devapatla — website + admin

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind 4 · Supabase (Auth, Postgres, Storage, RLS) · Zod · PWA · en / te / ur / ar (RTL for ur, ar).

**Public website:** https://jamiamasjid-swart.vercel.app/
- The public site can run from verified local data (`src/lib/data/seed.ts`) and the real photos in `public/media/` (see docs/PHOTO-CREDITS.md).
- The admin has been tested only in **fixture mode** and against the database rules in PGlite. It is **untested against a live Supabase project.**

## Run locally
```bash
npm install
cp .env.example .env.local      # optional; leave Supabase empty to use local data
npm run dev                     # http://localhost:3000 → redirects to /en
npm run build && npm start      # production build
```

### Admin in fixture mode (no Supabase, UI review only)
```bash
npm run build && JM_ADMIN_FIXTURES=1 npx next start -p 3100
# open http://localhost:3100/admin/login — any password works for:
# superadmin, imam.sample, treasurer.sample, editor.sample (suspended.sample is refused)
```
Fixture mode works like this:
- It shows sample accounts and permissions.
- It **refuses every write**.
- It switches itself off when Supabase is configured or the app runs on Vercel.

## Checks
```bash
npm run typecheck   # tsc --noEmit
npm run lint        # eslint
npm test            # vitest: prayer logic, validation, permissions/RBAC, CSV, image checks, photo safety net, DB rules (PGlite)
npm run build && JM_ADMIN_FIXTURES=1 npx next start -p 3100 &
npm run e2e         # Playwright: public site + admin (routes per role, exports, axe WCAG 2.2 AA, Day/Night, 360–1440 px, no-JS, screenshots)
```
If the Playwright browser version differs, set `PW_CHROME=/path/to/chrome`.

## Admin (4 roles)
Roles: **Super Admin, Imam, Treasurer, Editor**.
- A designation is only a starting **permission template**.
- The Super Admin sets per-user permissions per module and action (View, Create, Edit, Delete, Approve, Publish, Export). The matrix has Select All, Deselect All and Apply Role Template.
- Permissions are enforced in three places:
  - **server actions and route guards**: `src/lib/permissions.ts`, `src/lib/admin/context.ts`;
  - **Postgres RLS + guard triggers**: `supabase/migrations/0002_security.sql`;
  - so hiding a sidebar item is never the only protection.

Routes:
- `/admin/login`, `/admin`
- prayers, donations, expenses, reports, gallery, content, events, announcements
- users, permissions, audit-logs, settings

Rules:
- **Login.** Sign-in uses a username and password. The username maps to an internal Supabase Auth e-mail on the server. Passwords are never stored or shown by the app; Supabase Auth hashes them.
- **New accounts.** Each one gets a temporary password and must change it at first sign-in. Two-step verification (TOTP) is supported.
- **Rate limits.** Login attempts are limited per IP and per username.
- **Finance records are append-only.** Corrections and voids keep the original. A donation or expense needs a second person to verify it.
- **Reports.** They are generated from recorded rows only. They are approved and published separately.
- **Audit log.** Every change is logged (`audit_logs`, written by triggers and RPCs).
- **PDF.** "Report → Print / Save as PDF" opens a print-ready page. You save the PDF through the browser; no PDF library is bundled.

## Connect Supabase
Steps are in **docs/SETUP.md**, in short:
1. Create a project.
2. Run the migrations.
3. Turn off public sign-up and turn on TOTP.
4. Set the env vars.
5. Run `node scripts/provision-super-admin.mjs` once.
6. Create the other accounts from /admin/users.

## Deployment and release checks
The existing site is hosted on Vercel. For a custom domain, set `NEXT_PUBLIC_SITE_URL` to the public HTTPS origin. Set the other variables from `.env.example` in the host. See [feature review and staging checklist](docs/FEATURE-REVIEW.md) before promoting admin or payment changes. `SUPABASE_SERVICE_ROLE_KEY` is server-only.
