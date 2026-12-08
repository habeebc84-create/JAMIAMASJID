# Jamia Masjid, Devapatla — website + admin

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind 4 · PostgreSQL (free Neon via Vercel; own sign-in, RLS, file storage) · Zod · PWA · en / te / ur / ar (RTL for ur, ar).

**Status:** live at https://jamiamasjid-swart.vercel.app/ (auto-deploys from `main`).
- The public site runs fully from verified local data (`src/lib/data/seed.ts`) and the four real photos in `public/media/` (see docs/PHOTO-CREDITS.md), with no environment variables.
- The admin needs `DATABASE_URL` (Neon) and, once, `ADMIN_SETUP_TOKEN`; see docs/SETUP.md. Until then it shows "Admin is not connected yet". It has been tested in fixture mode, against the database rules in PGlite, and end to end against a PostgreSQL wire-protocol server — **not yet on Neon itself.**

## Run locally
```bash
npm install
cp .env.example .env.local      # optional; leave DATABASE_URL empty to use local data
npm run dev                     # http://localhost:3000 → redirects to /en
npm run build && npm start      # production build
```

### Admin in fixture mode (no database, UI review only)
```bash
npm run build && JM_ADMIN_FIXTURES=1 npx next start -p 3100
# open http://localhost:3100/admin/login — any password works for:
# superadmin, imam.sample, treasurer.sample, editor.sample (suspended.sample is refused)
```
Fixture mode works like this:
- It shows sample accounts and permissions.
- It **refuses every write**.
- It switches itself off when DATABASE_URL is set or the app runs on Vercel.

## Checks
```bash
npm run typecheck   # tsc --noEmit
npm run lint        # eslint
npm test            # vitest: prayer logic, validation, permissions/RBAC, CSV, image checks, photo safety net, DB rules + app backend (PGlite)
npm run build && JM_ADMIN_FIXTURES=1 npx next start -p 3100 &
npm run e2e         # Playwright: public site + admin (routes per role, exports, axe WCAG 2.2 AA, Day/Night, 360–1440 px, no-JS, screenshots)
```
`e2e/live-db.spec.ts` (real database: setup, sign-in, TOTP, new staff account) runs only with `E2E_LIVE_DB=1`; see docs/SETUP.md.
If the Playwright browser version differs, set `PW_CHROME=/path/to/chrome`.

## Admin (4 roles)
Roles: **Super Admin, Imam, Treasurer, Editor**.
- A designation is only a starting **permission template**.
- The Super Admin sets per-user permissions per module and action (View, Create, Edit, Delete, Approve, Publish, Export). The matrix has Select All, Deselect All and Apply Role Template.
- Permissions are enforced in three places:
  - **server actions and route guards**: `src/lib/permissions.ts`, `src/lib/admin/context.ts`;
  - **Postgres RLS + guard triggers**: `db/migrations/0002_security.sql`;
  - so hiding a sidebar item is never the only protection.

Routes:
- `/admin/login`, `/admin`
- prayers, donations, expenses, reports, gallery, content, events, announcements
- users, permissions, audit-logs, settings

Rules:
- **Login.** Sign-in uses a username and password. Passwords are hashed with scrypt and never shown. Sessions are server-side rows; the browser holds only a random HttpOnly cookie token.
- **New accounts.** Each one gets a temporary password and must change it at first sign-in. Two-step verification (TOTP) is supported.
- **Rate limits.** Login attempts are limited per IP and per username.
- **Finance records are append-only.** Corrections and voids keep the original. A donation or expense needs a second person to verify it.
- **Reports.** They are generated from recorded rows only. They are approved and published separately.
- **Audit log.** Every change is logged (`audit_logs`, written by triggers and RPCs).
- **PDF.** "Report → Print / Save as PDF" opens a print-ready page. You save the PDF through the browser; no PDF library is bundled.

## Connect the database
Steps are in **docs/SETUP.md**, in short:
1. Vercel → Storage → add **Neon** (free) to the project for Production; it sets `DATABASE_URL`.
2. Add `ADMIN_SETUP_TOKEN` (24+ random characters, server-only) and redeploy.
3. Open `/admin/setup`, create **jmsuperadmin** with your own password (the page then switches itself off).
4. Create the other accounts from /admin/users.

The schema is created automatically on the first admin request; `npm run db:migrate` does the same by hand.

## Deploy
Free-first: Vercel Hobby (the existing project). `DATABASE_URL` and `ADMIN_SETUP_TOKEN` are server-only secrets — never `NEXT_PUBLIC_`, never in git or chat.
