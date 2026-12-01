# Jamia Masjid, Devapatla — website

Next.js 16 (App Router) · TypeScript · Tailwind 4 · Supabase (Auth, Postgres, Storage, RLS) · Zod · PWA · en / te / ur / ar (RTL for ur, ar).

Status: **local build only — not pushed, not deployed.** The public site runs fully from verified local data (`src/lib/data/seed.ts`).
The admin dashboard (`/admin`) needs a Supabase project and is **untested against a live Supabase** so far.

## Run locally
```bash
npm install
cp .env.example .env.local      # optional; leave Supabase empty to use local data
npm run dev                     # http://localhost:3000 → redirects to /en
npm run build && npm start      # production
```

## Checks
```bash
npm run typecheck   # tsc --noEmit
npm run lint        # eslint
npm test            # vitest: prayer logic (Asia/Kolkata, past midnight), validation, RBAC, i18n, CSV, uploads
npm run build && npx next start -p 3100 &
npm run e2e         # Playwright: screenshots (1440/768/390, Day+Night, ur/ar RTL), axe, overflow, console, reduced motion
```
If the Playwright browser version differs, set `PW_CHROME=/path/to/chrome-headless-shell`.

## Connect Supabase (later)
1. Create a project (free tier). Note: the owner's two free Supabase projects are in use — decide on a third project, an upgrade, or Neon + a separate auth before starting.
2. SQL editor: run `supabase/migrations/0001_init.sql`, `0002_rls.sql`, `0003_admin_events.sql`, then `supabase/seed.sql`.
3. Authentication → Users: invite the first administrator, then grant `super_admin` with the SQL in `supabase/seed.sql`.
4. Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SITE_URL`. Rebuild.
5. Enter committee-approved prayer times in Admin → Prayer Times (blank = "to be confirmed").

## Roles
super_admin, committee_member, imam, treasurer, content_editor — enforced in server actions (`src/lib/admin/context.ts`, `src/lib/rbac.ts`) **and** in Postgres RLS. Donations visible to super_admin + treasurer only; payment details need a second admin to verify; financial rows are append-only; photos can't be published without recorded permission; education needs religious-authority approval.

## Deploy (not done — needs the owner's go-ahead)
Free-first: Vercel Hobby or Cloudflare Pages/Workers (OpenNext). Set the env vars above in the host. See docs/.
